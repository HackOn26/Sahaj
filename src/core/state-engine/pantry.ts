// Pantry twin (§5.1). Pure functions: given a household's purchase stream they
// learn a per-SKU consumption rate, estimate current stock, and predict the
// probability of stocking out before the next delivery cycle. No I/O, no clock
// reads — `now` is always passed in.
import type { Category, PantryState, PurchaseEvent } from '../types';

const DAY_MS = 86_400_000;
export const DELIVERY_CYCLE_DAYS = 3;
const EWMA_ALPHA = 0.5;
/** Fewer than this many gap observations → fall back to the cohort default. */
export const MIN_OBSERVATIONS = 3;

export function clamp01(x: number): number {
  if (x < 0) return 0;
  if (x > 1) return 1;
  return x;
}

/**
 * EWMA (α = 0.5) over an ordered list of per-gap rate observations, oldest
 * first. Recent gaps dominate. Returns 0 for an empty list.
 */
export function ewma(observations: number[], alpha = EWMA_ALPHA): number {
  if (observations.length === 0) return 0;
  let value = observations[0] ?? 0;
  for (let i = 1; i < observations.length; i += 1) {
    value = alpha * (observations[i] ?? 0) + (1 - alpha) * value;
  }
  return value;
}

export interface PantryInput {
  household_id: string;
  sku: string;
  category: Category;
  /** All purchases of this SKU by this household (any order). Must be non-empty. */
  purchases: PurchaseEvent[];
  /** Cohort default consumption_rate_per_day for this category. */
  cohortRatePerDay: number;
  /** Number of skip events recorded for this SKU (dampens rate + confidence). */
  skipCount: number;
  now: Date;
}

/**
 * Per-gap rate observations: for each consecutive purchase pair, the earlier
 * pack's units consumed over the gap. Same-day pairs (gap 0) are skipped.
 */
export function gapObservations(sorted: PurchaseEvent[]): number[] {
  const obs: number[] = [];
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    if (!prev || !curr) continue;
    const gapDays = (new Date(curr.purchased_at).getTime() - new Date(prev.purchased_at).getTime()) / DAY_MS;
    if (gapDays <= 0) continue;
    obs.push(prev.pack_units / gapDays);
  }
  return obs;
}

export function computePantryState(input: PantryInput): PantryState {
  const { purchases, cohortRatePerDay, skipCount, now } = input;
  if (purchases.length === 0) {
    throw new Error(`computePantryState requires >=1 purchase for ${input.sku}`);
  }

  const sorted = [...purchases].sort((a, b) =>
    a.purchased_at.localeCompare(b.purchased_at),
  );
  const observations = gapObservations(sorted);

  // Skip events dampen the learned cadence (§5.1 skip handling).
  const skipRateFactor = Math.pow(0.85, Math.max(0, skipCount));
  const skipConfFactor = Math.pow(0.9, Math.max(0, skipCount));

  const baseRate =
    observations.length >= MIN_OBSERVATIONS ? ewma(observations) : cohortRatePerDay;
  const rate = baseRate * skipRateFactor;

  const last = sorted[sorted.length - 1];
  const lastTime = last ? new Date(last.purchased_at).getTime() : now.getTime();
  const daysSince = Math.max(0, (now.getTime() - lastTime) / DAY_MS);
  const lastPackUnits = last ? last.pack_units : 0;

  const estStock = Math.max(0, lastPackUnits - rate * daysSince);

  const cycleConsumption = rate * DELIVERY_CYCLE_DAYS;
  const pStockout =
    rate > 0 ? clamp01((cycleConsumption - estStock) / cycleConsumption) : 0;

  const confidence = clamp01(
    Math.min(1, observations.length / 5) * Math.pow(0.98, daysSince) * skipConfFactor,
  );

  return {
    household_id: input.household_id,
    sku: input.sku,
    est_stock_units: estStock,
    consumption_rate_per_day: rate,
    rate_confidence: confidence,
    last_observed: last ? last.purchased_at : now.toISOString(),
    p_stockout_next_cycle: pStockout,
  };
}

export interface HouseholdPantryInput {
  household_id: string;
  purchases: PurchaseEvent[];
  /** product_id → number of skip events recorded. */
  skipCounts: Record<string, number>;
  cohortRateFor: (category: Category) => number;
  now: Date;
}

/** Compute pantry states for every SKU the household has purchased at least once. */
export function computeHouseholdPantry(input: HouseholdPantryInput): PantryState[] {
  // Defensive: only this household's purchases count, even if the caller passes
  // a shared multi-household event list.
  const bySku = new Map<string, PurchaseEvent[]>();
  for (const e of input.purchases) {
    if (e.household_id !== input.household_id) continue;
    const list = bySku.get(e.product_id) ?? [];
    list.push(e);
    bySku.set(e.product_id, list);
  }

  const states: PantryState[] = [];
  for (const [sku, events] of bySku) {
    const category = events[0]?.category;
    if (!category) continue;
    states.push(
      computePantryState({
        household_id: input.household_id,
        sku,
        category,
        purchases: events,
        cohortRatePerDay: input.cohortRateFor(category),
        skipCount: input.skipCounts[sku] ?? 0,
        now: input.now,
      }),
    );
  }
  // Deterministic order by sku.
  states.sort((a, b) => a.sku.localeCompare(b.sku));
  return states;
}
