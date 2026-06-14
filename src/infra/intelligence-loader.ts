// Load pre-computed household intelligence for cart personalization
// In production: reads from Supabase tables, cached in Redis
// Currently: returns empty intelligence, real data builds from orders

import type { HouseholdIntelligence } from '@/core/intelligence';

/**
 * Load household intelligence profile
 * This runs ONCE per cart build, before scoring products
 * 
 * In production:
 * - Queries 5 tables in parallel
 * - Cached in Redis (5min TTL)
 * - Busted when constitution_version increments
 * 
 * Currently:
 * - Returns empty intelligence (no demo data)
 * - Real data accumulates via learner after orders
 */
export async function loadHouseholdIntelligence(
  householdId: string,
  _occasion: string | null,
): Promise<HouseholdIntelligence> {
  // TODO: Query actual tables when DB writes are implemented
  // For now, return empty intelligence so it doesn't affect real results
  
  return {
    household_id: householdId,
    affinity_scores: new Map(),
    occasion_memory: new Map(),
    substitution_signals: [],
    pantry_estimates: new Map(),
    member_weights: new Map(),
  };
}
