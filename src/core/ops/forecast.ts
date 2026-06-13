// Deterministic mock demand aggregator (§3 screen 5). Simulates pseudo-
// households per pincode and projects 48h SKU demand with p10/p90 bands. Pure
// and seedless — same pincode → same forecast (no randomness). This stands in
// for summing real draft baskets + stockout probabilities across a pincode.
import { OpsForecast, type OpsForecast as OpsForecastType } from '../types';

const HORIZON_DAYS = 2; // 48h

export interface ForecastSku {
  sku: string;
  /** Cohort consumption rate per day for this SKU's category. */
  cohortRatePerDay: number;
}

/** djb2 string hash → non-negative integer. Deterministic. */
function hash(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i += 1) {
    h = (h * 33) ^ s.charCodeAt(i);
  }
  return h >>> 0;
}

export function buildForecast(pincode: string, skus: ForecastSku[]): OpsForecastType {
  const households = 40 + (hash(pincode) % 60); // 40..99 pseudo-households

  const sku_demand = skus
    .map(({ sku, cohortRatePerDay }) => {
      const propensity = 0.3 + (hash(`${pincode}|${sku}`) % 71) / 100; // 0.30..1.00
      const perHousehold = cohortRatePerDay * HORIZON_DAYS;
      const expected = Math.round(households * propensity * perHousehold);
      return {
        sku,
        expected_units: expected,
        p10: Math.round(expected * 0.7),
        p90: Math.round(expected * 1.4),
      };
    })
    .sort((a, b) => b.expected_units - a.expected_units || a.sku.localeCompare(b.sku));

  return OpsForecast.parse({ pincode, horizon_hours: 48, sku_demand });
}
