// Deterministic 8-week purchase history for the demo household (home_001).
// Cadences and last-purchase offsets are tuned so the §9 M2 acceptance
// criteria hold at SEED_NOW: milk p_stockout > 0.8, detergent in [0.3,0.9],
// a once-bought item (paneer) falls back to a cohort default, and the six
// biryani-reel pantry items are well stocked.
import type { Category, PurchaseEvent } from '../src/core/types';

const HOUSEHOLD_ID = 'home_001';
const WINDOW_DAYS = 56; // 8 weeks
const DAY_MS = 86_400_000;

export interface CadenceSpec {
  product_id: string;
  category: Category;
  cadence_days: number;
  last_offset_days: number; // days before SEED_NOW of the most recent purchase
  pack_units: number;
  max_count?: number; // cap number of events (for once-bought items)
}

// Core cadence staples + biryani-coverage purchases.
const SPECS: CadenceSpec[] = [
  // milk every 2 days, last bought 2 days ago -> est stock 0 -> p_stockout ~1
  { product_id: 'p-milk-amul-taaza-1l', category: 'milk', cadence_days: 2, last_offset_days: 2, pack_units: 1.0 },
  // bread every 4 days, last 3 days ago -> partially depleted, appears in digest
  { product_id: 'p-bread-harvest-gold-400g', category: 'bread', cadence_days: 4, last_offset_days: 3, pack_units: 1.0 },
  // atta monthly, recently bought -> well stocked
  { product_id: 'p-atta-aashirvaad-5kg', category: 'atta', cadence_days: 30, last_offset_days: 5, pack_units: 1.0 },
  // detergent monthly, last ~29 days ago -> p_stockout mid-window [0.3,0.9]
  { product_id: 'p-detergent-surf-excel-1kg', category: 'detergent', cadence_days: 30, last_offset_days: 29, pack_units: 1.0 },
  // coffee every 21 days -> well stocked
  { product_id: 'p-coffee-nescafe-100g', category: 'coffee', cadence_days: 21, last_offset_days: 10, pack_units: 1.0 },
  // --- biryani reel pantry coverage (6 items, all well stocked with est_stock >= 1) ---
  { product_id: 'p-rice-india-gate-basmati-5kg', category: 'rice', cadence_days: 30, last_offset_days: 4, pack_units: 2.0 },
  { product_id: 'p-oil-amul-ghee-1l', category: 'oil', cadence_days: 30, last_offset_days: 3, pack_units: 2.0 },
  { product_id: 'p-curd-amul-400g', category: 'curd', cadence_days: 5, last_offset_days: 1, pack_units: 2.0 },
  // paneer bought exactly once -> fewer than 3 observations -> cohort default
  { product_id: 'p-paneer-amul-200g', category: 'paneer', cadence_days: 30, last_offset_days: 2, pack_units: 2.0, max_count: 1 },
  { product_id: 'p-vegetable-onion-1kg', category: 'vegetable', cadence_days: 5, last_offset_days: 2, pack_units: 2.0 },
  { product_id: 'p-vegetable-potato-1kg', category: 'vegetable', cadence_days: 7, last_offset_days: 2, pack_units: 2.0 },
];

function eventsFor(householdId: string, spec: CadenceSpec, seedNow: Date): PurchaseEvent[] {
  const events: PurchaseEvent[] = [];
  let offset = spec.last_offset_days;
  while (offset <= WINDOW_DAYS) {
    const purchasedAt = new Date(seedNow.getTime() - offset * DAY_MS);
    events.push({
      household_id: householdId,
      product_id: spec.product_id,
      pack_units: spec.pack_units,
      category: spec.category,
      purchased_at: purchasedAt.toISOString(),
    });
    if (spec.max_count !== undefined && events.length >= spec.max_count) break;
    offset += spec.cadence_days;
  }
  return events;
}

/** Build an 8-week purchase history for any household from its cadence specs. */
export function buildHistoryFor(
  seedNow: Date,
  householdId: string,
  specs: CadenceSpec[],
): PurchaseEvent[] {
  const all: PurchaseEvent[] = [];
  for (const spec of specs) {
    all.push(...eventsFor(householdId, spec, seedNow));
  }
  all.sort((a, b) => a.purchased_at.localeCompare(b.purchased_at));
  return all;
}

/** Build the demo household's (home_001) full 8-week purchase history. */
export function buildOrderHistory(seedNow: Date): PurchaseEvent[] {
  return buildHistoryFor(seedNow, HOUSEHOLD_ID, SPECS);
}
