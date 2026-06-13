// Per-household market-basket association rules — the "don't forget" engine.
//
// Treats each calendar day a household shopped as one basket, then mines
// classic association metrics (support, confidence, lift) over item pairs.
// Given the items currently in a draft, it surfaces the items most often
// bought ALONGSIDE them that aren't in the draft yet — e.g. "you usually add
// bananas with milk." Pure and deterministic: same purchases → same rules.
//
// NOTE: purchases must already be scoped to a single household (callers use
// repos.purchases.listByHousehold). The model is meaningless across households.
import type { PurchaseEvent } from './types';

export interface CoPurchaseSuggestion {
  /** The item to suggest adding. */
  product_id: string;
  /** The in-basket item that most strongly pulls it in ("…with milk"). */
  trigger_product_id: string;
  /** P(suggestion in basket | trigger in basket), over historical baskets. */
  confidence: number;
  /** Number of historical baskets containing both trigger and suggestion. */
  support: number;
  /** confidence / base-rate(suggestion). >1 means a positive association. */
  lift: number;
}

export interface AssociationModel {
  /** Distinct baskets (shopping days) the model was built from. */
  readonly basketCount: number;
  /**
   * Rank items frequently co-bought with the given basket but not already in
   * it. Deterministic order: confidence desc, then support desc, then id asc.
   */
  suggest(basketProductIds: readonly string[], limit?: number): CoPurchaseSuggestion[];
}

export interface AssociationOptions {
  /** Min baskets a pair must co-occur in to be considered (noise floor). */
  minSupport?: number;
  /** Min P(suggestion | trigger) for a suggestion to surface. */
  minConfidence?: number;
  /** Min lift — only positively-associated pairs (default just above 1). */
  minLift?: number;
}

const DEFAULTS = { minSupport: 2, minConfidence: 0.3, minLift: 1.0001 } as const;

function dayKey(iso: string): string {
  return iso.slice(0, 10); // YYYY-MM-DD
}

/** Build a co-purchase association model from one household's purchase history. */
export function buildAssociationModel(
  purchases: readonly PurchaseEvent[],
  options: AssociationOptions = {},
): AssociationModel {
  const minSupport = options.minSupport ?? DEFAULTS.minSupport;
  const minConfidence = options.minConfidence ?? DEFAULTS.minConfidence;
  const minLift = options.minLift ?? DEFAULTS.minLift;

  // Group into baskets: one set of distinct product ids per shopping day.
  const baskets = new Map<string, Set<string>>();
  for (const e of purchases) {
    const key = dayKey(e.purchased_at);
    const set = baskets.get(key) ?? new Set<string>();
    set.add(e.product_id);
    baskets.set(key, set);
  }
  const basketCount = baskets.size;

  // itemCount[p] = # baskets containing p; pair[a][b] = # baskets with both.
  const itemCount = new Map<string, number>();
  const pair = new Map<string, Map<string, number>>();
  for (const set of baskets.values()) {
    const items = [...set];
    for (const a of items) {
      itemCount.set(a, (itemCount.get(a) ?? 0) + 1);
    }
    for (let i = 0; i < items.length; i += 1) {
      for (let j = i + 1; j < items.length; j += 1) {
        const a = items[i] as string;
        const b = items[j] as string;
        bump(pair, a, b);
        bump(pair, b, a);
      }
    }
  }

  function suggest(basketProductIds: readonly string[], limit = 3): CoPurchaseSuggestion[] {
    if (basketCount === 0) return [];
    const inBasket = new Set(basketProductIds);
    const best = new Map<string, CoPurchaseSuggestion>();

    for (const trigger of inBasket) {
      const triggerBaskets = itemCount.get(trigger) ?? 0;
      if (triggerBaskets === 0) continue;
      const coItems = pair.get(trigger);
      if (!coItems) continue;
      for (const [candidate, support] of coItems) {
        if (inBasket.has(candidate)) continue;
        if (support < minSupport) continue;
        const confidence = support / triggerBaskets;
        if (confidence < minConfidence) continue;
        const baseRate = (itemCount.get(candidate) ?? 0) / basketCount;
        const lift = baseRate > 0 ? confidence / baseRate : 0;
        if (lift < minLift) continue;
        const prev = best.get(candidate);
        if (!prev || isStronger({ confidence, support, lift }, prev)) {
          best.set(candidate, {
            product_id: candidate,
            trigger_product_id: trigger,
            confidence,
            support,
            lift,
          });
        }
      }
    }

    return [...best.values()]
      .sort((a, b) => (isStronger(a, b) ? -1 : isStronger(b, a) ? 1 : a.product_id.localeCompare(b.product_id)))
      .slice(0, Math.max(0, limit));
  }

  return { basketCount, suggest };
}

function bump(map: Map<string, Map<string, number>>, a: string, b: string): void {
  const inner = map.get(a) ?? new Map<string, number>();
  inner.set(b, (inner.get(b) ?? 0) + 1);
  map.set(a, inner);
}

interface Strength {
  confidence: number;
  support: number;
  lift: number;
}

/** Strict "a beats b" used both for picking the best trigger and final ranking. */
function isStronger(a: Strength, b: Strength): boolean {
  if (a.confidence !== b.confidence) return a.confidence > b.confidence;
  if (a.support !== b.support) return a.support > b.support;
  return a.lift > b.lift;
}
