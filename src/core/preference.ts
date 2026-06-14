// The relevance ledger's NEGATIVE half — what the household does NOT want.
//
// Mainstream e-commerce logs what you ADD and throws away the rest. But the
// richest "what's not even required" signal lives in the discarded stream:
// items added-then-removed, lines skipped from a digest, repeated removes, and a
// deliberate "show me less of this" dismiss on a feed card. We score that stream
// into a per-product and per-category AVERSION (0..1), a
// household REGRET rate, and an explicit SUPPRESSED list the feed honours so it
// stops re-exposing rejected items. Pure + deterministic: same events + same
// `now` → same ledger.
import type { InteractionEvent, SkipEvent } from './types';

export interface Aversion {
  /** product_id → aversion 0..1 (1 = strongly rejected). */
  by_product: Record<string, number>;
  /** category → aversion 0..1 (down-ranks a whole category, never hard-blocks). */
  by_category: Record<string, number>;
  /** Fraction of recent adds the household later pulled back (0..1). */
  regret_rate: number;
  /** product_ids whose aversion crossed the suppression threshold. */
  suppressed: string[];
}

export interface AversionInput {
  interactions: InteractionEvent[];
  skips: SkipEvent[];
  now: Date;
  /** Roll a product's aversion up to its category. */
  categoryOf: (productId: string) => string | undefined;
}

const DAY_MS = 86_400_000;
const WINDOW_DAYS = 45; // only recent negatives count
const HALF_LIFE_DAYS = 30; // a rejection fades as it ages
const W_DOUBT = 1.0; // added, then removed — a clear "not for me"
const W_DISMISS = 1.0; // a deliberate in-app "show me less of this" — strong + intentional
const W_SKIP = 0.6; // a digest line dropped before confirm — softer, passive
const W_REMOVE = 0.5; // removed without a tracked prior add
const K_PRODUCT = 0.9; // saturation for per-product score
const K_CATEGORY = 0.4; // gentler saturation so one dislike ≠ kill a category
const SUPPRESS_AT = 0.5; // aversion ≥ this → drop from suggestions

function daysAgo(iso: string, now: Date): number {
  return (now.getTime() - new Date(iso).getTime()) / DAY_MS;
}
/** Recency decay — a negative loses half its weight every HALF_LIFE_DAYS. */
function decay(iso: string, now: Date): number {
  return Math.pow(0.5, daysAgo(iso, now) / HALF_LIFE_DAYS);
}
function saturate(raw: number, k: number): number {
  return Math.round((1 - Math.exp(-k * raw)) * 100) / 100;
}

export function deriveAversion(input: AversionInput): Aversion {
  const { interactions, skips, now, categoryOf } = input;
  const inWindow = (iso: string): boolean => daysAgo(iso, now) <= WINDOW_DAYS && daysAgo(iso, now) >= 0;

  // Accumulate raw negative weight per product.
  const raw = new Map<string, number>();
  const bump = (id: string, w: number): void => {
    raw.set(id, (raw.get(id) ?? 0) + w);
  };

  // add-then-remove (doubt) vs lone remove: walk interactions in time order,
  // tracking the last add per product so a remove can tell the two apart.
  const ordered = [...interactions].filter((e) => inWindow(e.at)).sort((a, b) => a.at.localeCompare(b.at));
  const lastAdd = new Map<string, number>();
  const doubtProducts = new Set<string>();
  const addedProducts = new Set<string>();
  for (const e of ordered) {
    if (!e.product_id) continue;
    if (e.kind === 'add') {
      lastAdd.set(e.product_id, new Date(e.at).getTime());
      addedProducts.add(e.product_id);
    } else if (e.kind === 'remove') {
      const hadAdd = lastAdd.has(e.product_id);
      bump(e.product_id, (hadAdd ? W_DOUBT : W_REMOVE) * decay(e.at, now));
      if (hadAdd) doubtProducts.add(e.product_id);
    } else if (e.kind === 'skip') {
      // A deliberate "not for me" tap on a feed card — strong, intentional.
      bump(e.product_id, W_DISMISS * decay(e.at, now));
    }
  }
  // Explicit skips (digest line dropped before confirm).
  for (const s of skips) {
    if (!inWindow(s.created_at)) continue;
    bump(s.product_id, W_SKIP * decay(s.created_at, now));
  }

  // Per-product score + category roll-up.
  const byProduct: Record<string, number> = {};
  const catRaw = new Map<string, number>();
  const suppressed: string[] = [];
  for (const [id, r] of raw) {
    const score = saturate(r, K_PRODUCT);
    byProduct[id] = score;
    if (score >= SUPPRESS_AT) suppressed.push(id);
    const cat = categoryOf(id);
    if (cat) catRaw.set(cat, (catRaw.get(cat) ?? 0) + r);
  }
  const byCategory: Record<string, number> = {};
  for (const [cat, r] of catRaw) byCategory[cat] = saturate(r, K_CATEGORY);

  const regret = addedProducts.size > 0 ? doubtProducts.size / addedProducts.size : 0;

  return {
    by_product: byProduct,
    by_category: byCategory,
    regret_rate: Math.round(regret * 100) / 100,
    suppressed: suppressed.sort(),
  };
}
