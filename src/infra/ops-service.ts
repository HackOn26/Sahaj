// Wires the pure forecast to the catalog + cohort config. Picks a fixed set of
// top SKUs and projects their 48h demand for a pincode.
import { buildForecast, type ForecastSku } from '@/core/ops/forecast';
import type { OpsForecast } from '@/core/types';
import type { Repositories } from '@/core/repos';
import { cohortRateFor } from './config';

export const TOP_SKUS = [
  'p-milk-amul-taaza-1l',
  'p-bread-harvest-gold-400g',
  'p-atta-aashirvaad-5kg',
  'p-rice-india-gate-basmati-5kg',
  'p-detergent-surf-excel-1kg',
  'p-coffee-nescafe-100g',
  'p-popcorn-act2-butter-90g',
  'p-soft_drink-coca-cola-2l',
  'p-chips-lays-classic-90g',
  'p-ice_cream-amul-vanilla-1l',
] as const;

export const OPS_PINCODES = ['560034', '560001', '560078', '110001'] as const;

export async function forecastForPincode(
  repos: Repositories,
  pincode: string,
): Promise<OpsForecast> {
  const products = await repos.catalog.getMany([...TOP_SKUS]);
  const byId = new Map(products.map((p) => [p.product_id, p]));
  const skus: ForecastSku[] = TOP_SKUS.flatMap((sku) => {
    const product = byId.get(sku);
    if (!product) return [];
    return [{ sku, cohortRatePerDay: cohortRateFor(product.category) }];
  });
  return buildForecast(pincode, skus);
}
