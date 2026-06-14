// Load pre-computed household intelligence for cart personalization
// In production: reads from Supabase tables, cached in Redis
// In demo: uses seeded data from demo-intelligence.ts

import type { HouseholdIntelligence } from '@/core/intelligence';
import {
  DEMO_AFFINITY,
  DEMO_OCCASION_MEMORY,
  DEMO_SUBSTITUTION,
  DEMO_PANTRY,
  DEMO_MEMBER_WEIGHTS,
} from '@/data/demo-intelligence';

/**
 * Load household intelligence profile
 * This runs ONCE per cart build, before scoring products
 * 
 * In production:
 * - Queries 5 tables in parallel
 * - Cached in Redis (5min TTL)
 * - Busted when constitution_version increments
 * 
 * For demo:
 * - Returns seeded data instantly
 */
export async function loadHouseholdIntelligence(
  householdId: string,
  occasion: string | null,
): Promise<HouseholdIntelligence> {
  // For demo, return seeded data
  // TODO: In production, query actual tables
  
  const affinityMap = new Map<string, number>();
  for (const a of DEMO_AFFINITY) {
    affinityMap.set(a.product_id, a.affinity_score);
  }
  
  const occasionMap = new Map<string, 'always_add' | 'suggest' | 'never_add'>();
  if (occasion) {
    const memories = DEMO_OCCASION_MEMORY[occasion] || [];
    for (const m of memories) {
      occasionMap.set(m.product_id, m.signal);
    }
  }
  
  const pantryMap = new Map<string, typeof DEMO_PANTRY[0]>();
  for (const p of DEMO_PANTRY) {
    pantryMap.set(p.category, p);
  }
  
  const memberMap = new Map<string, number>();
  for (const m of DEMO_MEMBER_WEIGHTS) {
    memberMap.set(m.member_id, m.weight);
  }
  
  return {
    household_id: householdId,
    affinity_scores: affinityMap,
    occasion_memory: occasionMap,
    substitution_signals: DEMO_SUBSTITUTION,
    pantry_estimates: pantryMap,
    member_weights: memberMap,
  };
}
