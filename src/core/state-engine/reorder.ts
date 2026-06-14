// Reorder-point optimisation (inventory science) on top of the Bayesian rate
// posterior. Instead of "you're running low", compute the exact stock level at
// which to reorder so the household hits a target service level (probability of
// NOT stocking out before the next delivery arrives).
//
//   reorder point = lead-time demand + safety stock
//   lead-time demand = mean_rate · L
//   safety stock     = z · σ_rate · √L         (z from the service level)
//
// This is the classic (s, S) inventory model, parameterised per household per
// SKU from the consumption posterior. Pure + deterministic.
import type { RatePosterior } from './forecast';

/** z-scores for common service levels (one-sided normal quantiles). */
const Z: Record<number, number> = { 0.9: 1.2816, 0.95: 1.6449, 0.99: 2.3263 };

export interface ReorderPolicy {
  /** Stock level (in pack-units) at which to reorder. */
  reorder_point: number;
  /** Buffer above expected lead-time demand, in units. */
  safety_stock: number;
  /** Expected consumption during the delivery lead time, in units. */
  lead_demand: number;
  /** Target probability of not running out before delivery. */
  service_level: number;
  /** Days of cover left at the posterior mean rate (Infinity if rate ~0). */
  days_cover: number;
  /** True when current stock has fallen to/below the reorder point. */
  reorder_now: boolean;
}

export interface ReorderOptions {
  /** Delivery lead time in days (quick-commerce ≈ same day). */
  leadTimeDays?: number;
  serviceLevel?: 0.9 | 0.95 | 0.99;
}

export function reorderPolicy(
  post: RatePosterior,
  estStockUnits: number,
  opts: ReorderOptions = {},
): ReorderPolicy {
  const L = Math.max(0.25, opts.leadTimeDays ?? 1);
  const sl = opts.serviceLevel ?? 0.95;
  const z = Z[sl] ?? Z[0.95] ?? 1.6449;

  const leadDemand = Math.max(0, post.mean) * L;
  const safetyStock = Math.max(0, z * post.std * Math.sqrt(L));
  const rop = leadDemand + safetyStock;
  const daysCover = post.mean > 1e-6 ? estStockUnits / post.mean : Infinity;

  return {
    reorder_point: rop,
    safety_stock: safetyStock,
    lead_demand: leadDemand,
    service_level: sl,
    days_cover: daysCover,
    reorder_now: estStockUnits <= rop,
  };
}
