// Scoring (§5.3 step 3) and per-line confidence. Pure and deterministic.
import type { CartChecks, Product } from '../types';
import type { Slot } from '../missions/graph';
import type { HouseholdIntelligence } from '../intelligence';
import { FRESHNESS_PENALTY_DAYS, daysUntilExpiry } from './filter';

export const AFFINITY_CAP = 1.5;

/** Legacy affinity — used when intelligence not available */
export function affinity(timesBought: number): number {
  return Math.min(AFFINITY_CAP, 1 + 0.1 * timesBought);
}

export function freshnessFactor(product: Product, now: Date): number {
  if (!product.perishable) return 1.0;
  const days = daysUntilExpiry(product, now);
  if (days !== null && days < FRESHNESS_PENALTY_DAYS) return 0.7;
  return 1.0;
}

/** 
 * utility = behavioral signals + quality signals
 * 
 * Behavioral signals (most important):
 * - Affinity score: 0-40 points from purchase history
 * - Occasion memory: always_add +35, suggest +15, never_add = -999
 * - Substitution: chosen +20, rejected -25
 * - Pantry stock: reduce optional items if well-stocked -20
 * 
 * Quality signals (lower weight):
 * - Slot weight baseline
 * - Freshness penalty for near-expiry
 * - Complaint rate penalty
 */
export function utility(
  product: Product,
  slot: Slot,
  timesBought: number,
  now: Date,
  occasionMultiplier = 1.0,
  intelligence?: HouseholdIntelligence,
): number {
  let score = 0;
  
  // === BEHAVIORAL SIGNALS (primary) ===
  if (intelligence) {
    // Affinity from purchase history — most important
    const affinityScore = intelligence.affinity_scores.get(product.product_id) || 0;
    score += affinityScore * 40; // 0-40 points
    
    // Occasion memory — always_add items get huge boost
    const signal = intelligence.occasion_memory.get(product.product_id);
    if (signal === 'always_add') score += 35;
    else if (signal === 'suggest') score += 15;
    else if (signal === 'never_add') return -999; // Hard exclude
    
    // Substitution signals — revealed preference
    const wasRejected = intelligence.substitution_signals.some(
      s => s.rejected_product_id === product.product_id
    );
    const wasChosen = intelligence.substitution_signals.some(
      s => s.chosen_product_id === product.product_id
    );
    if (wasRejected) score -= 25;
    if (wasChosen) score += 20;
    
    // Pantry check — don't add what they likely have
    const pantry = intelligence.pantry_estimates.get(product.category);
    if (pantry && pantry.estimated_stock_remaining > 0.6 && !slot.required) {
      score -= 20; // Reduce optional items if well-stocked
    }
  } else {
    // Fallback to legacy affinity if no intelligence
    score += slot.weight * affinity(timesBought);
  }
  
  // === QUALITY SIGNALS (secondary) ===
  score += slot.weight * 0.5; // Slot importance baseline
  score -= product.complaint_rate * 10; // Complaint penalty
  score *= freshnessFactor(product, now); // Freshness multiplier
  
  // For large occasions, prefer premium items
  if (occasionMultiplier > 1.5) {
    score += Math.min(product.price_inr / 100, 0.5);
  }
  
  return score;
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
