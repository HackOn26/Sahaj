// Digest trigger (§5.1). Selects which low-stock SKUs should surface in the
// scheduled draft basket, honouring per-criticality thresholds and per-category
// autopilot settings. Pure; the route handler turns these candidates into a
// DraftBasket via the solver/explainer.
import {
  type Criticality,
  type HouseholdProfile,
  type PantryState,
  type Product,
  autopilotFor,
  criticalityFor,
} from '../types';

/** p_stockout threshold above which a SKU is "running low", per criticality. */
export const THETA: Record<Criticality, number> = {
  high: 0.4,
  medium: 0.6,
  low: 0.8,
};

export interface DigestCandidate {
  product: Product;
  pantry: PantryState;
  criticality: Criticality;
  /** 'add' = pre-checked line; 'suggest' = "Add?" affordance (autopilot=suggest). */
  channel: 'add' | 'suggest';
  /** Estimated days of stock remaining, for the explanation string. */
  days_left: number;
}

function daysLeft(pantry: PantryState): number {
  if (pantry.consumption_rate_per_day <= 0) return Infinity;
  return pantry.est_stock_units / pantry.consumption_rate_per_day;
}

/**
 * Select digest candidates: SKUs whose stockout probability exceeds the
 * threshold for their category criticality AND whose category autopilot is not
 * 'off'. Sorted by stockout probability desc, then product_id for determinism.
 */
export function selectDigestCandidates(
  profile: HouseholdProfile,
  pantryStates: PantryState[],
  products: Product[],
): DigestCandidate[] {
  const productBySku = new Map(products.map((p) => [p.product_id, p]));
  const candidates: DigestCandidate[] = [];

  for (const pantry of pantryStates) {
    const product = productBySku.get(pantry.sku);
    if (!product) continue;

    const autopilot = autopilotFor(profile, product.category);
    if (autopilot === 'off') continue;

    const criticality = criticalityFor(profile, product.category);
    if (pantry.p_stockout_next_cycle <= THETA[criticality]) continue;

    candidates.push({
      product,
      pantry,
      criticality,
      channel: autopilot === 'suggest' ? 'suggest' : 'add',
      days_left: daysLeft(pantry),
    });
  }

  candidates.sort((a, b) => {
    const diff = b.pantry.p_stockout_next_cycle - a.pantry.p_stockout_next_cycle;
    if (diff !== 0) return diff;
    return a.product.product_id.localeCompare(b.product.product_id);
  });

  return candidates;
}
