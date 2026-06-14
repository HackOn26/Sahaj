-- Behavioral Memory System for Household Intelligence
-- These tables power real personalization without additional LLM calls

-- Table 1: Affinity Scores (what each household actually orders)
CREATE TABLE household_affinity (
  household_id TEXT NOT NULL REFERENCES household_profiles(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  affinity_score FLOAT NOT NULL DEFAULT 0 CHECK (affinity_score >= 0 AND affinity_score <= 1),
  order_count INT NOT NULL DEFAULT 0,
  last_ordered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reorder_rate FLOAT NOT NULL DEFAULT 0,
  avg_rating_given FLOAT CHECK (avg_rating_given >= 0 AND avg_rating_given <= 5),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (household_id, product_id)
);

CREATE INDEX idx_affinity_household ON household_affinity(household_id, affinity_score DESC);
CREATE INDEX idx_affinity_updated ON household_affinity(updated_at);

-- Table 2: Occasion Memory (what gets ordered for movie_night vs party)
CREATE TABLE occasion_memory (
  household_id TEXT NOT NULL REFERENCES household_profiles(id) ON DELETE CASCADE,
  occasion TEXT NOT NULL,
  product_id TEXT NOT NULL,
  appearance_count INT NOT NULL DEFAULT 0,
  removal_count INT NOT NULL DEFAULT 0,
  last_appeared_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  signal TEXT NOT NULL DEFAULT 'suggest' CHECK (signal IN ('always_add', 'suggest', 'never_add')),
  PRIMARY KEY (household_id, occasion, product_id)
);

CREATE INDEX idx_occasion_household ON occasion_memory(household_id, occasion, signal);

-- Table 3: Substitution Signals (when user swaps Pepsi for Thums Up)
CREATE TABLE substitution_signals (
  household_id TEXT NOT NULL REFERENCES household_profiles(id) ON DELETE CASCADE,
  rejected_product_id TEXT NOT NULL,
  chosen_product_id TEXT NOT NULL,
  occasion TEXT,
  count INT NOT NULL DEFAULT 1,
  last_signal_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (household_id, rejected_product_id)
);

CREATE INDEX idx_substitution_household ON substitution_signals(household_id, count DESC);

-- Table 4: Pantry Estimates (avoid adding what they likely have)
CREATE TABLE pantry_estimates (
  household_id TEXT NOT NULL REFERENCES household_profiles(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  avg_order_interval_days FLOAT NOT NULL DEFAULT 30,
  last_ordered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  estimated_stock_remaining FLOAT NOT NULL DEFAULT 1.0 CHECK (estimated_stock_remaining >= 0 AND estimated_stock_remaining <= 1),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (household_id, category)
);

CREATE INDEX idx_pantry_household ON pantry_estimates(household_id);

-- Table 5: Member Weights (who drives orders in the household)
CREATE TABLE member_weights (
  household_id TEXT NOT NULL REFERENCES household_profiles(id) ON DELETE CASCADE,
  member_id TEXT NOT NULL,
  order_initiation_count INT NOT NULL DEFAULT 0,
  item_addition_count INT NOT NULL DEFAULT 0,
  weight FLOAT NOT NULL DEFAULT 0 CHECK (weight >= 0 AND weight <= 1),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (household_id, member_id)
);

CREATE INDEX idx_member_household ON member_weights(household_id);
