// Demo intelligence data — makes the cart feel smart from day one
// In production, this builds up from real orders via learner.ts

import type {
  AffinityScore,
  OccasionMemory,
  SubstitutionSignal,
  PantryEstimate,
  MemberWeight,
} from '@/core/intelligence';

const DEMO_HOUSEHOLD_ID = 'h_jannik_haus';

// What this household actually orders — frequency and recency
export const DEMO_AFFINITY: AffinityScore[] = [
  // High affinity — ordered frequently
  { product_id: 'sku_042_thums_up', affinity_score: 0.94, order_count: 12, last_ordered_at: '2026-06-10', reorder_rate: 0.5 },
  { product_id: 'sku_001_lays', affinity_score: 0.87, order_count: 9, last_ordered_at: '2026-06-08', reorder_rate: 0.38 },
  { product_id: 'sku_107_amul_milk', affinity_score: 0.95, order_count: 24, last_ordered_at: '2026-06-13', reorder_rate: 0.96 },
  { product_id: 'sku_089_amul_ice_cream', affinity_score: 0.76, order_count: 6, last_ordered_at: '2026-05-28', reorder_rate: 0.25 },
  { product_id: 'sku_003_kurkure', affinity_score: 0.71, order_count: 5, last_ordered_at: '2026-06-05', reorder_rate: 0.21 },
  
  // Medium affinity
  { product_id: 'sku_005_bingo', affinity_score: 0.62, order_count: 4, last_ordered_at: '2026-05-20', reorder_rate: 0.17 },
  { product_id: 'sku_011_britannia_goodday', affinity_score: 0.68, order_count: 7, last_ordered_at: '2026-06-01', reorder_rate: 0.29 },
  { product_id: 'sku_014_parle_g', affinity_score: 0.79, order_count: 11, last_ordered_at: '2026-06-12', reorder_rate: 0.46 },
  
  // Low affinity — tried once or twice
  { product_id: 'sku_033_pepsi', affinity_score: 0.21, order_count: 1, last_ordered_at: '2026-04-15', reorder_rate: 0.04 },
  { product_id: 'sku_099_diet_coke', affinity_score: 0.15, order_count: 1, last_ordered_at: '2026-03-20', reorder_rate: 0.04 },
];

// What gets ordered for movie_night specifically
export const DEMO_OCCASION_MEMORY: Record<string, OccasionMemory[]> = {
  movie_night: [
    // Always ordered
    { product_id: 'sku_042_thums_up', signal: 'always_add', appearance_count: 8, removal_count: 0 },
    { product_id: 'sku_001_lays', signal: 'always_add', appearance_count: 7, removal_count: 0 },
    
    // Sometimes ordered
    { product_id: 'sku_089_amul_ice_cream', signal: 'suggest', appearance_count: 3, removal_count: 0 },
    { product_id: 'sku_003_kurkure', signal: 'suggest', appearance_count: 2, removal_count: 0 },
    
    // Never — removed multiple times
    { product_id: 'sku_033_pepsi', signal: 'never_add', appearance_count: 1, removal_count: 3 },
    { product_id: 'sku_099_diet_coke', signal: 'never_add', appearance_count: 0, removal_count: 2 },
  ],
  
  house_party: [
    { product_id: 'sku_042_thums_up', signal: 'always_add', appearance_count: 4, removal_count: 0 },
    { product_id: 'sku_001_lays', signal: 'always_add', appearance_count: 4, removal_count: 0 },
    { product_id: 'sku_003_kurkure', signal: 'always_add', appearance_count: 3, removal_count: 0 },
    { product_id: 'sku_089_amul_ice_cream', signal: 'suggest', appearance_count: 2, removal_count: 0 },
  ],
};

// Revealed preference — when user swapped products
export const DEMO_SUBSTITUTION: SubstitutionSignal[] = [
  { rejected_product_id: 'sku_033_pepsi', chosen_product_id: 'sku_042_thums_up', count: 3 },
  { rejected_product_id: 'sku_099_diet_coke', chosen_product_id: 'sku_042_thums_up', count: 2 },
  { rejected_product_id: 'sku_005_bingo', chosen_product_id: 'sku_001_lays', count: 4 },
];

// What's likely in their pantry right now
export const DEMO_PANTRY: PantryEstimate[] = [
  { category: 'cold_drinks', estimated_stock_remaining: 0.2, avg_order_interval_days: 7 }, // running low
  { category: 'chips', estimated_stock_remaining: 0.4, avg_order_interval_days: 10 },
  { category: 'milk', estimated_stock_remaining: 0.3, avg_order_interval_days: 3 }, // need soon
  { category: 'cleaning', estimated_stock_remaining: 0.8, avg_order_interval_days: 30 }, // well stocked
  { category: 'biscuits', estimated_stock_remaining: 0.6, avg_order_interval_days: 14 },
];

// Who drives orders in this household
export const DEMO_MEMBER_WEIGHTS: MemberWeight[] = [
  { member_id: 'Jannik', weight: 0.6 }, // Primary shopper
  { member_id: 'Arjun', weight: 0.3 }, // Adds items often
  { member_id: 'Priya', weight: 0.1 }, // Rarely interacts
];
