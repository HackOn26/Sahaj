// #1 Trip prediction: "your next shop is ~D days out, these N items." Bridges
// the pure Bayesian forecast (src/core/state-engine/forecast.ts) to the repos.
// Zero user effort — it reads only the household's own purchase history.
import { forecastSku, predictTrip, type TripItem } from '@/core/state-engine';
import type { Repositories } from '@/core/repos';
import type { PurchaseEvent } from '@/core/types';
import { cohortRateFor } from './config';

const DAY_MS = 86_400_000;

export interface TripItemView {
  product_id: string;
  name: string;
  category: string;
  days_low: number;
  days_mid: number;
  days_high: number;
  confidence: number;
}

export interface TripForecastView {
  /** Days until the next worthwhile shop, or null if nothing's due soon. */
  days_until: number | null;
  /** ISO date of the predicted shop (null when days_until is null). */
  predicted_date: string | null;
  item_count: number;
  items: TripItemView[];
}

export async function getTripForecast(
  repos: Repositories,
  householdId: string,
  now: Date,
): Promise<TripForecastView> {
  const [pantry, purchases, products] = await Promise.all([
    repos.pantry.listByHousehold(householdId),
    repos.purchases.listByHousehold(householdId),
    repos.catalog.listAll(),
  ]);

  const bySku = new Map<string, PurchaseEvent[]>();
  for (const e of purchases) {
    const list = bySku.get(e.product_id) ?? [];
    list.push(e);
    bySku.set(e.product_id, list);
  }
  const productById = new Map(products.map((p) => [p.product_id, p]));

  const items: TripItem[] = [];
  const meta = new Map<string, { name: string; category: string }>();
  for (const state of pantry) {
    const product = productById.get(state.sku);
    if (!product) continue;
    const { stockout } = forecastSku(bySku.get(state.sku) ?? [], state, cohortRateFor(product.category));
    items.push({ product_id: state.sku, ...stockout });
    meta.set(state.sku, { name: product.name, category: product.category });
  }

  const trip = predictTrip(items, { horizonDays: 10, minItems: 3 });
  const predicted_date =
    trip.days_until === null ? null : new Date(now.getTime() + trip.days_until * DAY_MS).toISOString();

  return {
    days_until: trip.days_until,
    predicted_date,
    item_count: trip.item_count,
    items: trip.items.map((i) => ({
      product_id: i.product_id,
      name: meta.get(i.product_id)?.name ?? i.product_id,
      category: meta.get(i.product_id)?.category ?? '',
      days_low: i.days_low,
      days_mid: i.days_mid,
      days_high: i.days_high,
      confidence: i.confidence,
    })),
  };
}
