// Behavioral Intelligence — household-specific learning from orders
// This is what makes carts feel like they "know" the household.

export interface AffinityScore {
  product_id: string;
  affinity_score: number; // 0-1
  order_count: number;
  last_ordered_at: string;
  reorder_rate: number;
}

export interface OccasionMemory {
  product_id: string;
  signal: 'always_add' | 'suggest' | 'never_add';
  appearance_count: number;
  removal_count: number;
}

export interface SubstitutionSignal {
  rejected_product_id: string;
  chosen_product_id: string;
  count: number;
}

export interface PantryEstimate {
  category: string;
  estimated_stock_remaining: number; // 0-1
  avg_order_interval_days: number;
}

export interface MemberWeight {
  member_id: string;
  weight: number; // 0-1
}

/** Pre-computed household intelligence — loaded once per cart build */
export interface HouseholdIntelligence {
  household_id: string;
  affinity_scores: Map<string, number>; // product_id → score
  occasion_memory: Map<string, 'always_add' | 'suggest' | 'never_add'>; // product_id → signal
  substitution_signals: SubstitutionSignal[];
  pantry_estimates: Map<string, PantryEstimate>; // category → estimate
  member_weights: Map<string, number>; // member_id → weight
}
