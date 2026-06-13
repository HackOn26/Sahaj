// Predictive layer on top of the pantry twin (§5.1). PURE and ADDITIVE — it does
// not touch the existing deterministic p_stockout used by the digest trigger.
//
// #4 Bayesian consumption: instead of a single EWMA point rate, model the
// consumption rate as a distribution. A Normal–Normal conjugate update blends a
// cohort PRIOR with the household's observed per-gap rates, so a SKU with thin
// history leans on the cohort (wide, low-confidence) while a well-observed SKU
// is tight and confident. The posterior's spread is the honesty signal we show.
//
// #1 Trip prediction: turn per-SKU stockout dates into ONE answer — "your next
// worthwhile shop is ~D days out, these N items." Predicts the whole trip, not
// one item at a time.
import { clamp01, gapObservations } from './pantry';
import type { PantryState, PurchaseEvent } from '../types';

const MIN_RATE = 1e-6;
/** Prior spread as a fraction of the cohort mean (how unsure we are a priori). */
const PRIOR_CV = 0.6;
/** Per-observation noise as a fraction of the cohort mean. */
const OBS_CV = 0.5;

export interface RatePosterior {
  /** Posterior mean consumption rate (units/day). */
  mean: number;
  /** Posterior standard deviation — the uncertainty. */
  std: number;
  /** Concentration of the posterior, 1/(1+CV) ∈ (0,1]. High = confident. */
  confidence: number;
  /** Number of inter-purchase gap observations that informed it. */
  observations: number;
}

/**
 * Normal–Normal conjugate posterior for the consumption rate. Prior mean is the
 * cohort rate; each positive per-gap rate is one observation. With no
 * observations the posterior equals the (wide) prior — exactly the "lean on the
 * cohort when unsure" behaviour.
 */
export function consumptionPosterior(
  perGapRates: number[],
  cohortRatePerDay: number,
): RatePosterior {
  const mu0 = Math.max(MIN_RATE, cohortRatePerDay);
  const priorVar = (mu0 * PRIOR_CV) ** 2;
  const obsVar = (mu0 * OBS_CV) ** 2;

  let precision = 1 / priorVar;
  let weightedSum = mu0 / priorVar;
  let n = 0;
  for (const r of perGapRates) {
    if (r <= 0) continue;
    precision += 1 / obsVar;
    weightedSum += r / obsVar;
    n += 1;
  }

  const mean = weightedSum / precision;
  const std = Math.sqrt(1 / precision);
  const cv = mean > 0 ? std / mean : 1;
  return { mean, std, confidence: clamp01(1 / (1 + cv)), observations: n };
}

export interface StockoutForecast {
  /** Soonest plausible run-out (fast consumption, mean + z·std). */
  days_low: number;
  /** Expected run-out (posterior mean rate). */
  days_mid: number;
  /** Latest plausible run-out (slow consumption, mean − z·std). */
  days_high: number;
  confidence: number;
}

/**
 * Translate remaining stock + a rate posterior into a credible run-out window.
 * z=1 ≈ a 68% band. Larger rate ⇒ fewer days, so the FAST rate gives the low
 * (soonest) bound. Infinity means "won't run out on this rate".
 */
export function daysToStockout(
  estStock: number,
  post: RatePosterior,
  z = 1,
): StockoutForecast {
  const fast = post.mean + z * post.std;
  const slow = Math.max(MIN_RATE, post.mean - z * post.std);
  const div = (rate: number): number => (rate > 0 && estStock > 0 ? estStock / rate : estStock <= 0 ? 0 : Infinity);
  return {
    days_low: div(fast),
    days_mid: div(Math.max(MIN_RATE, post.mean)),
    days_high: div(slow),
    confidence: post.confidence,
  };
}

export interface TripItem {
  product_id: string;
  days_low: number;
  days_mid: number;
  days_high: number;
  confidence: number;
}

export interface TripForecast {
  /** Days until the next shop is worth making, or null if nothing's due soon. */
  days_until: number | null;
  /** How many tracked items are predicted low within the horizon. */
  item_count: number;
  /** The predicted-low items, soonest first. */
  items: TripItem[];
}

export interface TripOptions {
  /** Only consider items running out within this many days. */
  horizonDays?: number;
  /** A trip is "worth it" once at least this many items are low. */
  minItems?: number;
}

/**
 * Aggregate per-item run-out windows into a single "next trip" prediction. The
 * trip date is when the minItems-th soonest item runs low — i.e. when enough is
 * needed to justify a shop. Deterministic: ties break by product_id.
 */
export function predictTrip(items: TripItem[], opts: TripOptions = {}): TripForecast {
  const horizon = opts.horizonDays ?? 10;
  const minItems = opts.minItems ?? 3;
  const due = items
    .filter((i) => Number.isFinite(i.days_mid) && i.days_mid <= horizon)
    .sort((a, b) => (a.days_mid - b.days_mid) || a.product_id.localeCompare(b.product_id));
  if (due.length === 0) return { days_until: null, item_count: 0, items: [] };
  const idx = Math.min(due.length, minItems) - 1;
  return { days_until: due[idx]?.days_mid ?? null, item_count: due.length, items: due };
}

/**
 * Convenience: build a SKU's posterior + run-out window straight from its
 * purchases and current pantry state. Used by the trip service.
 */
export function forecastSku(
  purchases: PurchaseEvent[],
  state: Pick<PantryState, 'est_stock_units'>,
  cohortRatePerDay: number,
): { posterior: RatePosterior; stockout: StockoutForecast } {
  const sorted = [...purchases].sort((a, b) => a.purchased_at.localeCompare(b.purchased_at));
  const posterior = consumptionPosterior(gapObservations(sorted), cohortRatePerDay);
  return { posterior, stockout: daysToStockout(state.est_stock_units, posterior) };
}
