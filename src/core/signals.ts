// Behavioural signals — the "household understanding" engine. Where the rest of
// the app maps the PANTRY (when you run out, how much per pack), this maps the
// PERSON behind the basket: life-stage, health trajectory, money-emotion,
// decision-style and impulse — derived from the household's own event streams
// (purchases, skips, and in-app interactions). Pure + deterministic: same events
// + same `now` → same signals, so it's fully testable and cache-safe.
//
// SCALE NOTE: these are O(one household's recent events), never catalogue-wide.
// The expensive cross-user signals (cohort, co-purchase) live elsewhere and are
// meant to be precomputed offline. `deriveSignals` is the lazy-rollup tier; the
// cheap event-time updates happen as interactions are recorded (signals-service).
import type { InteractionEvent, Order, Product, PurchaseEvent, SkipEvent } from './types';
import { deriveAversion, type Aversion } from './preference';
import { derivePsychometrics, type Psychometrics } from './psychometrics';

// ── Category psychology buckets ─────────────────────────────────────────────
const FRESH = new Set(['milk', 'curd', 'paneer', 'butter', 'cheese', 'eggs', 'fruit', 'vegetable']);
const WHOLE_STAPLE = new Set(['atta', 'rice', 'oil', 'bread', 'dal']);
const PROCESSED = new Set(['chips', 'namkeen', 'biscuits', 'chocolate', 'popcorn', 'soft_drink', 'ice_cream', 'dessert', 'juice', 'noodles']);
const TREATS = new Set(['chips', 'namkeen', 'biscuits', 'chocolate', 'popcorn', 'soft_drink', 'ice_cream', 'dessert']);
const KID = new Set(['chips', 'namkeen', 'biscuits', 'chocolate', 'popcorn', 'ice_cream', 'noodles', 'soft_drink']);
const HEALTH = new Set(['ors', 'soup', 'tissues', 'thermometer']);
const ELDER = new Set(['ors', 'thermometer', 'tea', 'tissues']);

// Re-exported for consumers that ACT on the signals (e.g. the feed's fresh-nudge
// shelf) so the category definitions never drift from what the signals measure.
export const FRESH_CATEGORIES: readonly string[] = [...FRESH];
export const TREAT_CATEGORIES: readonly string[] = [...TREATS];

const DAY_MS = 86_400_000;
function daysAgo(iso: string, now: Date): number {
  return (now.getTime() - new Date(iso).getTime()) / DAY_MS;
}
function within(iso: string, now: Date, lo: number, hi: number): boolean {
  const d = daysAgo(iso, now);
  return d >= lo && d < hi;
}
function round2(x: number): number {
  return Math.round(x * 100) / 100;
}

// ── Output shapes ───────────────────────────────────────────────────────────
export interface LifeStage {
  label: 'family_with_kids' | 'elderly' | 'student_bachelor' | 'couple' | 'single' | 'unknown';
  confidence: number;
  signals: string[];
}
export interface Transition {
  direction: 'grew' | 'shrank';
  ratio: number; // recent volume / baseline volume
  evidence: string[];
}
export interface EventSpike {
  categories: string[];
  multiple: number; // peak day size vs typical
  days_ago: number;
}
export interface DietQuality {
  fresh_ratio: number;
  processed_ratio: number;
  trend: 'improving' | 'declining' | 'steady';
  window_days: number;
}
export interface Illness {
  items: string[];
  days_ago: number;
}
export interface PayCycle {
  day_of_month: number;
  phase: 'flush' | 'mid' | 'tight';
  clusters_early: boolean;
  note: string;
}
export interface TradeDown {
  recent_avg_unit_price: number;
  baseline_avg_unit_price: number;
  drop_pct: number;
}
export interface DecisionStyle {
  mode: 'autopilot_seeking' | 'exploring' | 'mixed';
  edit_rate: number; // manual adds+removes+swaps / total interactions
  explorer_score: number; // 0 = rebuys the same, 1 = always tries new
  doubt_set: string[]; // product_ids added-then-removed or repeatedly skipped
}
export interface StressBuy {
  items: string[];
  hour: number; // hour-of-day of the latest impulse (UTC)
}
export interface MemberAttribution {
  category: string;
  for: string;
}

export interface HouseholdSignals {
  household_id: string;
  members: number;
  life_stage: LifeStage;
  transition: Transition | null;
  event_spike: EventSpike | null;
  diet_quality: DietQuality;
  illness: Illness | null;
  pay_cycle: PayCycle;
  trade_down: TradeDown | null;
  decision: DecisionStyle;
  stress_buy: StressBuy | null;
  attributions: MemberAttribution[];
  /** The negative half of the relevance ledger — what to SUPPRESS. */
  preference: Aversion;
  /** Second-order metrics derived from the signals + raw streams. */
  psychometrics: Psychometrics;
  computed_at: string;
}

export interface SignalsInput {
  household_id: string;
  members: number;
  now: Date;
  purchases: PurchaseEvent[];
  skips: SkipEvent[];
  interactions: InteractionEvent[];
  orders: Order[];
  products: Product[];
}

export function deriveSignals(input: SignalsInput): HouseholdSignals {
  const { household_id, members, now, purchases, skips, interactions, orders, products } = input;
  const byId = new Map(products.map((p) => [p.product_id, p]));
  const catOf = (id: string): string | undefined => byId.get(id)?.category;

  // Computed once so the beneficiary + attribution logic can gate on it.
  const life = lifeStage(purchases, members, catOf);

  return {
    household_id,
    members,
    life_stage: life,
    transition: transition(purchases, now),
    event_spike: eventSpike(orders, purchases, now, catOf),
    diet_quality: dietQuality(purchases, now, catOf),
    illness: illness(purchases, now, catOf),
    pay_cycle: payCycle(orders, now),
    trade_down: tradeDown(purchases, byId, now),
    decision: decisionStyle(interactions, purchases, now),
    stress_buy: stressBuy(interactions, now),
    attributions: attributions(purchases, catOf, members, life.label),
    preference: deriveAversion({ interactions, skips, now, categoryOf: catOf }),
    psychometrics: derivePsychometrics({ purchases, interactions, skips, products, now, members, lifeStage: life.label }),
    computed_at: now.toISOString(),
  };
}

// ── 1. Life-stage (static archetype from the category signature) ────────────
function lifeStage(purchases: PurchaseEvent[], members: number, catOf: (id: string) => string | undefined): LifeStage {
  const cats = new Set<string>();
  for (const e of purchases) {
    const c = catOf(e.product_id);
    if (c) cats.add(c);
  }
  const has = (set: Set<string>) => [...set].some((c) => cats.has(c));
  const sig: string[] = [];

  if ([...ELDER].filter((c) => cats.has(c)).length >= 2 && members <= 2) {
    sig.push('health staples + small household');
    return { label: 'elderly', confidence: 0.7, signals: sig };
  }
  if (members >= 3) {
    const kid = has(KID);
    sig.push(`${members} members`);
    if (kid) sig.push('kid-friendly snacks');
    return { label: 'family_with_kids', confidence: kid ? 0.8 : 0.6, signals: sig };
  }
  if (members === 1 && (cats.has('noodles') || cats.has('chips')) && cats.size <= 7) {
    sig.push('instant food, low variety, solo');
    return { label: 'student_bachelor', confidence: 0.7, signals: sig };
  }
  if (members === 1) return { label: 'single', confidence: 0.55, signals: ['solo household'] };
  if (members === 2) return { label: 'couple', confidence: 0.55, signals: ['two-member household'] };
  return { label: 'unknown', confidence: 0.3, signals: [] };
}

// ── 2. Life-stage TRANSITION (recent volume vs baseline) ────────────────────
function transition(purchases: PurchaseEvent[], now: Date): Transition | null {
  const recent = purchases.filter((e) => within(e.purchased_at, now, 0, 21));
  const base = purchases.filter((e) => within(e.purchased_at, now, 21, 56));
  if (recent.length < 4 || base.length < 6) return null;
  const recentRate = recent.reduce((s, e) => s + e.pack_units, 0) / 21;
  const baseRate = base.reduce((s, e) => s + e.pack_units, 0) / 35;
  if (baseRate <= 0) return null;
  const ratio = recentRate / baseRate;
  if (ratio >= 1.4) return { direction: 'grew', ratio: round2(ratio), evidence: topCategories(recent) };
  if (ratio <= 0.6) return { direction: 'shrank', ratio: round2(ratio), evidence: topCategories(base) };
  return null;
}

// ── 3. Hosting / festival SPIKE (a one-off, not a new baseline) ─────────────
function eventSpike(
  orders: Order[],
  purchases: PurchaseEvent[],
  now: Date,
  catOf: (id: string) => string | undefined,
): EventSpike | null {
  if (orders.length < 4) return null;
  const sizes = orders.map((o) => ({ at: o.confirmed_at, n: o.lines.length }));
  const counts = sizes.map((s) => s.n).sort((a, b) => a - b);
  const median = counts[Math.floor(counts.length / 2)] ?? 0;
  if (median <= 0) return null;
  const recentBig = sizes
    .filter((s) => daysAgo(s.at, now) <= 14 && s.n >= median * 2 && s.n >= median + 3)
    .sort((a, b) => b.n - a.n)[0];
  if (!recentBig) return null;
  const dayCats = new Set<string>();
  for (const e of purchases) {
    if (Math.abs(daysAgo(e.purchased_at, now) - daysAgo(recentBig.at, now)) < 1) {
      const c = catOf(e.product_id);
      if (c) dayCats.add(c);
    }
  }
  return { categories: [...dayCats].slice(0, 6), multiple: round2(recentBig.n / median), days_ago: Math.round(daysAgo(recentBig.at, now)) };
}

// ── 4. Diet-quality drift (the basket as a health diary) ────────────────────
function dietQuality(purchases: PurchaseEvent[], now: Date, catOf: (id: string) => string | undefined): DietQuality {
  const score = (lo: number, hi: number) => {
    let fresh = 0;
    let processed = 0;
    for (const e of purchases) {
      if (!within(e.purchased_at, now, lo, hi)) continue;
      const c = catOf(e.product_id) ?? '';
      if (FRESH.has(c) || WHOLE_STAPLE.has(c)) fresh += e.pack_units;
      else if (PROCESSED.has(c)) processed += e.pack_units;
    }
    const total = fresh + processed;
    return total > 0 ? fresh / total : null;
  };
  const overall = score(0, 30) ?? 0.5;
  const recent = score(0, 15);
  const prior = score(15, 30);
  let trend: DietQuality['trend'] = 'steady';
  if (recent !== null && prior !== null) {
    if (recent - prior > 0.08) trend = 'improving';
    else if (prior - recent > 0.08) trend = 'declining';
  }
  return { fresh_ratio: round2(overall), processed_ratio: round2(1 - overall), trend, window_days: 30 };
}

// ── 5. Illness signal (ORS + soup + tissues spike off baseline) ─────────────
function illness(purchases: PurchaseEvent[], now: Date, catOf: (id: string) => string | undefined): Illness | null {
  const recentHealth = purchases.filter((e) => within(e.purchased_at, now, 0, 7) && HEALTH.has(catOf(e.product_id) ?? ''));
  const baseHealthPerWk = (purchases.filter((e) => within(e.purchased_at, now, 7, 56) && HEALTH.has(catOf(e.product_id) ?? '')).length / 7);
  const distinct = new Set(recentHealth.map((e) => catOf(e.product_id) ?? ''));
  // Two+ distinct health categories this week, above the household's baseline rate.
  if (distinct.size >= 2 && recentHealth.length > baseHealthPerWk + 1) {
    return { items: [...distinct], days_ago: Math.round(Math.min(...recentHealth.map((e) => daysAgo(e.purchased_at, now)))) };
  }
  return null;
}

// ── 6. Pay-cycle posture (money rhythm) ─────────────────────────────────────
function payCycle(orders: Order[], now: Date): PayCycle {
  const dom = now.getUTCDate();
  const daysInMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
  const phase: PayCycle['phase'] = dom <= 8 ? 'flush' : dom >= daysInMonth - 8 ? 'tight' : 'mid';
  // Do they historically spend big early in the month?
  let early = 0;
  let late = 0;
  for (const o of orders) {
    const d = new Date(o.confirmed_at).getUTCDate();
    if (d <= 10) early += o.totals.payable;
    else if (d >= 20) late += o.totals.payable;
  }
  const clustersEarly = early > late * 1.3;
  const note =
    phase === 'flush'
      ? 'salary just in — good time to stock up'
      : phase === 'tight'
        ? 'end of month — lean basket, prioritise essentials'
        : 'mid-month — steady';
  return { day_of_month: dom, phase, clusters_early: clustersEarly, note };
}

// ── 7. Trade-down stress (shift to cheaper / smaller) ───────────────────────
function tradeDown(purchases: PurchaseEvent[], byId: Map<string, Product>, now: Date): TradeDown | null {
  const avgPrice = (lo: number, hi: number) => {
    const prices: number[] = [];
    for (const e of purchases) {
      if (!within(e.purchased_at, now, lo, hi)) continue;
      const p = byId.get(e.product_id);
      if (p) prices.push(p.price_inr / Math.max(0.25, p.pack_units));
    }
    return prices.length >= 4 ? prices.reduce((s, x) => s + x, 0) / prices.length : null;
  };
  const recent = avgPrice(0, 21);
  const base = avgPrice(21, 56);
  if (recent === null || base === null || base <= 0) return null;
  const drop = (base - recent) / base;
  if (drop >= 0.15) {
    return { recent_avg_unit_price: Math.round(recent), baseline_avg_unit_price: Math.round(base), drop_pct: round2(drop) };
  }
  return null;
}

// ── 8. Decision style (from in-app interactions) ────────────────────────────
function decisionStyle(interactions: InteractionEvent[], purchases: PurchaseEvent[], now: Date): DecisionStyle {
  const recent = interactions.filter((e) => within(e.at, now, 0, 30));
  const total = recent.length || 1;
  // A digest "add" is the household ACCEPTING the routine, not editing it. Manual
  // edits = removes, swaps, and adds the user made from browse/feed/intent.
  const manual = recent.filter(
    (e) => e.kind === 'remove' || e.kind === 'swap' || (e.kind === 'add' && e.source !== 'digest'),
  ).length;
  const editRate = manual / total;
  const mode: DecisionStyle['mode'] = editRate >= 0.5 ? 'exploring' : editRate <= 0.2 ? 'autopilot_seeking' : 'mixed';

  // doubt set: added-then-removed (same product, remove after an add), or repeatedly skipped.
  const doubt = new Set<string>();
  const addedAt = new Map<string, number>();
  for (const e of [...interactions].sort((a, b) => a.at.localeCompare(b.at))) {
    if (!e.product_id) continue;
    if (e.kind === 'add') addedAt.set(e.product_id, new Date(e.at).getTime());
    if (e.kind === 'remove' && addedAt.has(e.product_id)) doubt.add(e.product_id);
  }

  // explorer score: fraction of recent purchases that are first-time SKUs.
  const seen = new Set<string>();
  let firstTime = 0;
  let recentCount = 0;
  for (const e of [...purchases].sort((a, b) => a.purchased_at.localeCompare(b.purchased_at))) {
    const isRecent = within(e.purchased_at, now, 0, 30);
    if (isRecent) {
      recentCount += 1;
      if (!seen.has(e.product_id)) firstTime += 1;
    }
    seen.add(e.product_id);
  }
  const explorer = recentCount > 0 ? round2(firstTime / recentCount) : 0;
  return { mode, edit_rate: round2(editRate), explorer_score: explorer, doubt_set: [...doubt].slice(0, 8) };
}

// ── 9. Stress / comfort-buy (off-hours treat impulse) ───────────────────────
function stressBuy(interactions: InteractionEvent[], now: Date): StressBuy | null {
  const lateTreatAdds = interactions
    .filter((e) => e.kind === 'add' && within(e.at, now, 0, 3) && isLateNight(e.at) && e.category !== undefined && TREATS.has(e.category))
    .sort((a, b) => b.at.localeCompare(a.at));
  if (lateTreatAdds.length === 0) return null;
  const items = [...new Set(lateTreatAdds.map((e) => e.product_id).filter((x): x is string => Boolean(x)))].slice(0, 5);
  const latest = lateTreatAdds[0];
  return { items, hour: latest ? new Date(latest.at).getUTCHours() : 0 };
}
function isLateNight(iso: string): boolean {
  const h = new Date(iso).getUTCHours();
  return h >= 22 || h < 5;
}

// ── 10. Who-it's-for (per-category member attribution hint) ──────────────────
// Gated by household structure: a category is only attributed to "the kids" /
// "an elder" when the household plausibly has them. A solo household's snacks
// aren't "for the kids" — they're just for them, so we don't over-attribute.
function attributions(
  purchases: PurchaseEvent[],
  catOf: (id: string) => string | undefined,
  members: number,
  lifeStage: string,
): MemberAttribution[] {
  const hasKids = lifeStage === 'family_with_kids';
  const hasElder = lifeStage === 'elderly';
  const solo = members <= 1;
  const cats = new Set<string>();
  for (const e of purchases) {
    const c = catOf(e.product_id);
    if (c) cats.add(c);
  }
  const out: MemberAttribution[] = [];
  for (const c of cats) {
    if (KID.has(c) && hasKids) out.push({ category: c, for: 'the kids' });
    else if (c === 'ors' || c === 'thermometer') out.push({ category: c, for: hasElder ? 'an elder' : solo ? 'you' : 'the family' });
    else if (c === 'coffee' || c === 'tea') out.push({ category: c, for: solo ? 'you' : 'the adults' });
  }
  return out.slice(0, 8);
}

function topCategories(events: PurchaseEvent[]): string[] {
  const c = new Map<string, number>();
  for (const e of events) c.set(e.category, (c.get(e.category) ?? 0) + e.pack_units);
  return [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([cat]) => cat);
}
