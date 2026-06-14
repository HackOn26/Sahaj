// Earned autopilot. A category climbs the autonomy ladder (off → suggest →
// prefill) only when the engine has EARNED trust there: enough repeat purchases
// AND a regular enough cadence that our prediction is reliable. Irregular
// categories get demoted — we'd rather suggest than wrongly prefill.
//
// This module only RECOMMENDS. The household constitution (profile.autopilot)
// is mutated solely by an explicit user API call (invariant #6); nothing here
// writes it. The service surfaces these as one-tap suggestions the user applies.
import type { AutopilotLevel, Product, PurchaseEvent } from './types';

const DAY_MS = 86_400_000;

/** Autonomy ladder, low → high. */
const RANK: Record<AutopilotLevel, number> = { off: 0, suggest: 1, prefill: 2 };
const LEVELS: AutopilotLevel[] = ['off', 'suggest', 'prefill'];

export interface AutopilotTrust {
  category: string;
  /** Inter-purchase gaps observed across this category's SKUs. */
  observations: number;
  /** 0..1 — how periodic the purchase cadence is (1 = perfectly regular). */
  regularity: number;
  /** 0..1 — observations vs. the count needed for full confidence. */
  coverage: number;
  /** 0..1 — earned trust = regularity × coverage. */
  trust: number;
  current_level: AutopilotLevel;
  recommended_level: AutopilotLevel;
  /** Whether the recommendation moves up, down, or holds. */
  status: 'promote' | 'demote' | 'hold';
  rationale: string;
}

export interface EarnedAutopilotOptions {
  /** Observations for full coverage credit. */
  fullCoverageObs?: number;
  /** Min trust to recommend prefill. */
  prefillTrust?: number;
  /** Min trust to recommend suggest. */
  suggestTrust?: number;
  /** Min observed gaps before we'll change a category's level at all. */
  minEvidence?: number;
}

const DEFAULTS: Required<EarnedAutopilotOptions> = {
  fullCoverageObs: 8,
  prefillTrust: 0.6,
  suggestTrust: 0.3,
  minEvidence: 3,
};

function clamp01(x: number): number {
  if (Number.isNaN(x)) return 0;
  return Math.max(0, Math.min(1, x));
}

/** Consecutive day-gaps for one SKU's purchases (chronological, gap > 0). */
function dayGaps(events: PurchaseEvent[]): number[] {
  const sorted = [...events].sort((a, b) => a.purchased_at.localeCompare(b.purchased_at));
  const gaps: number[] = [];
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    if (!prev || !curr) continue;
    const g = (new Date(curr.purchased_at).getTime() - new Date(prev.purchased_at).getTime()) / DAY_MS;
    if (g > 0) gaps.push(g);
  }
  return gaps;
}

/** Regularity from coefficient of variation: 1 - CV, clamped to [0,1]. */
function regularityOf(gaps: number[]): number {
  if (gaps.length < 2) return 0;
  const mean = gaps.reduce((s, g) => s + g, 0) / gaps.length;
  if (mean <= 0) return 0;
  const variance = gaps.reduce((s, g) => s + (g - mean) ** 2, 0) / gaps.length;
  const cv = Math.sqrt(variance) / mean;
  return clamp01(1 - cv);
}

function levelFor(trust: number, observations: number, opts: Required<EarnedAutopilotOptions>): AutopilotLevel {
  if (trust >= opts.prefillTrust && observations >= 6) return 'prefill';
  if (trust >= opts.suggestTrust && observations >= 3) return 'suggest';
  return 'off';
}

function rationaleFor(t: Omit<AutopilotTrust, 'rationale'>, enoughEvidence: boolean): string {
  const pct = Math.round(t.trust * 100);
  if (!enoughEvidence) {
    return t.observations === 0
      ? 'No repeat purchases yet — still learning your routine here.'
      : `Only ${t.observations} repeat ${t.observations === 1 ? 'buy' : 'buys'} so far — still learning before any change.`;
  }
  if (t.status === 'promote') {
    return t.recommended_level === 'prefill'
      ? `Regular cadence over ${t.observations} repeat buys (${pct}% trust) — safe to auto-fill.`
      : `Enough of a pattern (${pct}% trust) to start suggesting.`;
  }
  if (t.status === 'demote') {
    return t.recommended_level === 'off'
      ? `Erratic purchases (${pct}% trust) — paused until a pattern returns.`
      : `Irregular cadence (${pct}% trust) — back off to suggest before auto-filling.`;
  }
  return t.recommended_level === 'prefill'
    ? `Proven routine over ${t.observations} buys (${pct}% trust) — auto-fill confirmed.`
    : `Holding at ${t.current_level} (${pct}% trust).`;
}

/**
 * Per-category earned-trust assessment for a household.
 * @param purchases  this household's purchase events
 * @param products   catalog (to map product_id → category)
 * @param currentAutopilot  profile.autopilot map (category → level)
 */
export function earnedAutopilot(
  purchases: PurchaseEvent[],
  products: Product[],
  currentAutopilot: Record<string, AutopilotLevel>,
  options: EarnedAutopilotOptions = {},
): AutopilotTrust[] {
  const opts = { ...DEFAULTS, ...options };
  const categoryOf = new Map(products.map((p) => [p.product_id, p.category]));

  // Group purchases by category → by sku, so gaps are per-SKU then pooled.
  const byCategory = new Map<string, Map<string, PurchaseEvent[]>>();
  for (const e of purchases) {
    const category = categoryOf.get(e.product_id);
    if (!category) continue;
    const skuMap = byCategory.get(category) ?? new Map<string, PurchaseEvent[]>();
    const list = skuMap.get(e.product_id) ?? [];
    list.push(e);
    skuMap.set(e.product_id, list);
    byCategory.set(category, skuMap);
  }

  const out: AutopilotTrust[] = [];
  for (const [category, skuMap] of byCategory) {
    const gaps: number[] = [];
    for (const events of skuMap.values()) gaps.push(...dayGaps(events));

    const observations = gaps.length;
    const regularity = regularityOf(gaps);
    const coverage = clamp01(observations / opts.fullCoverageObs);
    const trust = clamp01(regularity * coverage);

    const current_level = currentAutopilot[category] ?? 'prefill';
    // Too little evidence is grounds to keep learning, never to revoke trust:
    // hold at the current level until a real pattern (or its absence) emerges.
    const enoughEvidence = observations >= opts.minEvidence;
    const recommended_level = enoughEvidence ? levelFor(trust, observations, opts) : current_level;
    const delta = RANK[recommended_level] - RANK[current_level];
    const status: AutopilotTrust['status'] = delta > 0 ? 'promote' : delta < 0 ? 'demote' : 'hold';

    const base: Omit<AutopilotTrust, 'rationale'> = {
      category,
      observations,
      regularity: Math.round(regularity * 100) / 100,
      coverage: Math.round(coverage * 100) / 100,
      trust: Math.round(trust * 100) / 100,
      current_level,
      recommended_level,
      status,
    };
    out.push({ ...base, rationale: rationaleFor(base, enoughEvidence) });
  }

  // Actionable first (promote/demote), then by trust descending.
  out.sort((a, b) => {
    const aAct = a.status === 'hold' ? 0 : 1;
    const bAct = b.status === 'hold' ? 0 : 1;
    return bAct - aAct || b.trust - a.trust || a.category.localeCompare(b.category);
  });
  return out;
}

export { LEVELS as AUTOPILOT_LEVELS, RANK as AUTOPILOT_RANK };
