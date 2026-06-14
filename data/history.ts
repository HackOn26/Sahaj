// Deterministic 8-week purchase history for the demo household (home_001).
// Offsets are tuned so that at SEED_NOW the §9 M2/M6 acceptance criteria hold
// (milk p_stockout ~1, detergent mid-window, paneer once-bought → cohort
// fallback, the six biryani-reel pantry items well stocked) AND a handful of
// non-biryani staples (butter, cola, chips) are due so Generate Cart is a full
// basket. The CadenceSpec engine here also powers the personas (data/personas.ts),
// including their brand alternation (elasticity) and recent cadence shifts (anomaly).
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
  // Seed a consumption change-point: the most recent `recent_count` inter-purchase
  // gaps use `recent_cadence_days` instead of the baseline `cadence_days`. A large
  // gap between the two cadences is what the anomaly detector flags.
  recent_cadence_days?: number;
  recent_count?: number;
}

// A household is "due" for a SKU when its most recent purchase is ~one cadence
// old (est_stock ≈ 0 → high p_stockout). Items with a small last_offset are
// freshly stocked and stay out of the digest. The biryani-reel pantry items
// (rice, oil, curd, paneer, onion, potato) are kept well-stocked so the reel demo
// greys them; a handful of non-biryani staples are kept due so Generate Cart
// produces a full basket, not just milk.
const SPECS: CadenceSpec[] = [
  // ── DUE NOW → these make the digest a full basket ───────────────────────────
  // milk every 2 days, last 2 days ago → est stock ~0, p_stockout ~1 (test-pinned)
  { product_id: 'p-milk-amul-taaza-1l', category: 'milk', cadence_days: 2, last_offset_days: 2, pack_units: 1.0 },
  // bread every 4 days, last 3 days ago → running low (test-pinned)
  { product_id: 'p-bread-harvest-gold-400g', category: 'bread', cadence_days: 4, last_offset_days: 3, pack_units: 1.0 },
  // butter every 6 days, last 5 → due (companion to bread; not a biryani item)
  { product_id: 'p-butter-amul-100g', category: 'butter', cadence_days: 6, last_offset_days: 5, pack_units: 1.0 },
  // banana — breakfast fruit, bought with milk, due now (co-purchase signal too)
  { product_id: 'p-fruit-banana-6pc', category: 'fruit', cadence_days: 3, last_offset_days: 3, pack_units: 1.0 },
  // coffee every 14 days, due now (the Sharmas drink coffee, not tea — this
  // asymmetry powers the "households like yours also buy tea" cohort rec)
  { product_id: 'p-coffee-nescafe-100g', category: 'coffee', cadence_days: 14, last_offset_days: 13, pack_units: 1.0 },

  // ── WELL STOCKED → recently bought, show as "you already have" ───────────────
  { product_id: 'p-atta-aashirvaad-5kg', category: 'atta', cadence_days: 30, last_offset_days: 5, pack_units: 1.0 },
  // detergent monthly, last ~29 days ago -> p_stockout mid-window [0.3,0.9] (test-pinned)
  { product_id: 'p-detergent-surf-excel-1kg', category: 'detergent', cadence_days: 30, last_offset_days: 29, pack_units: 1.0 },
  // ── biryani-reel pantry coverage (6 items, all well stocked, p_stockout < 0.2) ─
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
  let madeGaps = 0; // gaps stepped so far (from newest backwards)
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
    // The first `recent_count` gaps (the most recent ones) use the recent cadence.
    const useRecent =
      spec.recent_cadence_days !== undefined && madeGaps < (spec.recent_count ?? 0);
    offset += useRecent ? (spec.recent_cadence_days as number) : spec.cadence_days;
    madeGaps += 1;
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
