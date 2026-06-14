// Consumption change-point detection. We compare a household's RECENT buying
// rhythm for a SKU (the latest few inter-purchase gaps) against its BASELINE
// (all gaps). A sustained ratio shift flags a habit change — guests, a diet
// change, a festival — so the forecast can adapt instead of lagging. Pure.

export type ShiftDirection = 'up' | 'down' | 'stable';

export interface ConsumptionShift {
  baseline_rate: number;
  recent_rate: number;
  /** recent / baseline (1 = no change). */
  ratio: number;
  direction: ShiftDirection;
  /** True when the shift is large enough to act on. */
  significant: boolean;
}

export interface ShiftOptions {
  /** How many of the most-recent gaps count as "recent". */
  recentWindow?: number;
  /** Min |ratio−1| to call it significant. */
  threshold?: number;
}

/**
 * `perGapRates` are oldest-first per-gap consumption rates (units/day), the same
 * series the EWMA pantry model uses. Needs enough history to split recent vs base.
 */
export function detectShift(perGapRates: number[], opts: ShiftOptions = {}): ConsumptionShift | null {
  const window = opts.recentWindow ?? 3;
  const threshold = opts.threshold ?? 0.4;
  if (perGapRates.length < window + 2) return null;

  const recent = perGapRates.slice(-window);
  const baseline = perGapRates; // full series as the stable reference
  const recentRate = mean(recent);
  const baselineRate = mean(baseline);
  if (baselineRate <= 1e-6) return null;

  const ratio = recentRate / baselineRate;
  const direction: ShiftDirection = ratio > 1 + threshold ? 'up' : ratio < 1 - threshold ? 'down' : 'stable';
  return {
    baseline_rate: baselineRate,
    recent_rate: recentRate,
    ratio,
    direction,
    significant: direction !== 'stable',
  };
}

function mean(xs: number[]): number {
  if (xs.length === 0) return 0;
  return xs.reduce((s, x) => s + x, 0) / xs.length;
}
