// Scoring (§5.3 step 3) and per-line confidence. Pure and deterministic.
import type { CartChecks, Product } from '../types';
import type { Slot } from '../missions/graph';
import { FRESHNESS_PENALTY_DAYS, daysUntilExpiry } from './filter';

export const AFFINITY_CAP = 1.5;

export function affinity(timesBought: number): number {
  return Math.min(AFFINITY_CAP, 1 + 0.1 * timesBought);
}

export function freshnessFactor(product: Product, now: Date): number {
  if (!product.perishable) return 1.0;
  const days = daysUntilExpiry(product, now);
  if (days !== null && days < FRESHNESS_PENALTY_DAYS) return 0.7;
  return 1.0;
}

/** utility = weight × affinity × freshness − complaint_rate × 2 (§5.3 step 3). */
export function utility(
  product: Product,
  slot: Slot,
  timesBought: number,
  now: Date,
): number {
  return (
    slot.weight * affinity(timesBought) * freshnessFactor(product, now) -
    product.complaint_rate * 2
  );
}

/**
 * Per-line confidence in [0,1]. Deterministic blend of slot importance,
 * familiarity (times bought), product quality (rating) and check pass-state.
 */
export function lineConfidence(
  product: Product,
  slot: Slot,
  timesBought: number,
  checks: CartChecks,
): number {
  let c = 0.6;
  if (slot.required) c += 0.1;
  c += Math.min(0.2, 0.04 * timesBought);
  if (product.rating >= 4.3) c += 0.1;
  const allChecks = checks.in_stock && checks.allergy_safe && checks.budget_fit && checks.fresh;
  if (!allChecks) c -= 0.2;
  if (c < 0) return 0;
  if (c > 1) return 1;
  return c;
}
