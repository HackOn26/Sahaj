// Product specifics the catalogue doesn't store, but that we can DERIVE
// deterministically — the attributes mainstream e-commerce rarely maps to the
// person behind the basket:
//   health_score    0..1  nutrient density / inverse ultra-processed
//   prep_effort     'ready' | 'quick' | 'cook'  how much work to consume it
//   indulgence      0..1  functional ↔ hedonic (a need vs a treat)
//   shelf_life_days       intrinsic freshness window (drives waste-risk)
// Plus coverage-days — the one user×product attribute the user asked for first:
// "how long does THIS pack last THIS household" = pack_units ÷ consumption rate.
// Pure + deterministic: same product → same attributes. No I/O, no time.
import type { Product } from './types';

export type PrepEffort = 'ready' | 'quick' | 'cook';

export interface ProductInsight {
  /** 0..1, higher = more nourishing. Drives the precise diet nudge. */
  health_score: number;
  /** How much work to consume it. Drives the low-effort / time-poor lens. */
  prep_effort: PrepEffort;
  /** 0..1, higher = more of a treat. Drives comfort-buy and satisfying swaps. */
  indulgence: number;
  /** Intrinsic freshness window in days. Drives waste-risk for slow consumers. */
  shelf_life_days: number;
}

// Category → nourishment. Whole/fresh foods high; ultra-processed/treats low.
// Non-food categories sit at a neutral 0.5 (the score is only consulted for food).
const HEALTH: Record<string, number> = {
  vegetable: 0.95, fruit: 0.92, water: 0.9, eggs: 0.82, curd: 0.8, atta: 0.8,
  milk: 0.75, dryfruit: 0.75, rice: 0.7, paneer: 0.7, soup: 0.62, coffee: 0.6,
  tea: 0.6, bread: 0.55, cheese: 0.5, pasta: 0.5, oil: 0.45, juice: 0.45,
  butter: 0.4, spread: 0.4, popcorn: 0.35, biscuits: 0.3, noodles: 0.25,
  namkeen: 0.2, chocolate: 0.2, ice_cream: 0.2, dessert: 0.2, chips: 0.15,
  soft_drink: 0.1,
};

// Category → treat-ness (hedonic pull). Staples low, indulgences high.
const INDULGENCE: Record<string, number> = {
  chocolate: 0.9, ice_cream: 0.9, dessert: 0.9, soft_drink: 0.85, chips: 0.85,
  namkeen: 0.7, biscuits: 0.7, popcorn: 0.6, juice: 0.5, cheese: 0.4, spread: 0.4,
  butter: 0.35, dryfruit: 0.3, coffee: 0.3, tea: 0.3, bread: 0.2, paneer: 0.2,
  noodles: 0.3, pasta: 0.25, milk: 0.1, curd: 0.1, eggs: 0.1, rice: 0.08,
  atta: 0.08, oil: 0.08, fruit: 0.1, vegetable: 0.05, water: 0.02, soup: 0.2,
};

// Category → effort to consume.
const PREP: Record<string, PrepEffort> = {
  // eat as-is
  fruit: 'ready', milk: 'ready', curd: 'ready', chips: 'ready', namkeen: 'ready',
  biscuits: 'ready', chocolate: 'ready', popcorn: 'ready', soft_drink: 'ready',
  juice: 'ready', water: 'ready', ice_cream: 'ready', dessert: 'ready',
  bread: 'ready', butter: 'ready', cheese: 'ready', spread: 'ready', dryfruit: 'ready',
  // minimal heat / few minutes
  noodles: 'quick', pasta: 'quick', soup: 'quick', eggs: 'quick', coffee: 'quick',
  tea: 'quick', paneer: 'quick',
  // real cooking
  atta: 'cook', rice: 'cook', oil: 'cook', vegetable: 'cook',
};

// Category → intrinsic shelf life (days). Used when a SKU carries no expiry.
const SHELF_DAYS: Record<string, number> = {
  paneer: 5, milk: 5, fruit: 5, bread: 4, curd: 7, vegetable: 6, juice: 20,
  eggs: 21, butter: 60, cheese: 30, soup: 14,
};

/** Derive the product-psychology attributes for a SKU. Pure. */
export function productInsight(p: Product): ProductInsight {
  return {
    health_score: HEALTH[p.category] ?? 0.5,
    // Unknown categories default to 'cook' (conservative): we only claim "ready"
    // for categories we actually know are eat-as-is, so the effort signal and the
    // "Ready to eat" badge stay honest rather than inflated by unmapped SKUs.
    prep_effort: PREP[p.category] ?? 'cook',
    indulgence: INDULGENCE[p.category] ?? (p.perishable ? 0.1 : 0.2),
    shelf_life_days: SHELF_DAYS[p.category] ?? (p.perishable ? 7 : 365),
  };
}

/**
 * Coverage-days — how long one pack of THIS product lasts THIS household.
 * The original "product life" idea: pack_units ÷ daily consumption rate.
 * Returns Infinity when the household doesn't consume it (rate ≤ 0).
 */
export function coverageDays(packUnits: number, ratePerDay: number): number {
  if (ratePerDay <= 0) return Infinity;
  return packUnits / ratePerDay;
}
