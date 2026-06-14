// Substitution-elasticity learning. From a household's own purchase history we
// infer, per category, how BRAND-RIGID vs PRICE-FLEXIBLE they are:
//   • brand_loyalty = share of purchases that are the single most-bought brand
//   • price_spread  = coefficient of variation of prices actually paid
// This drives smarter swaps: don't offer a cheaper brand where the household is
// rigid; proactively surface savings where they're flexible. Pure + deterministic.
import type { Product, PurchaseEvent } from './types';

export type ElasticityVerdict = 'brand_rigid' | 'price_flexible' | 'mixed';

export interface CategoryElasticity {
  category: string;
  purchases: number;
  /** 0..1: 1 = always the same brand (rigid), lower = varies. */
  brand_loyalty: number;
  dominant_brand: string | null;
  /** Coefficient of variation of prices paid (0 = always same price tier). */
  price_spread: number;
  verdict: ElasticityVerdict;
}

export function categoryElasticity(
  purchases: PurchaseEvent[],
  products: Product[],
  minPurchases = 3,
): CategoryElasticity[] {
  const byId = new Map(products.map((p) => [p.product_id, p]));
  const byCat = new Map<string, { brands: Map<string, number>; prices: number[]; n: number }>();

  for (const e of purchases) {
    const product = byId.get(e.product_id);
    if (!product) continue;
    const bucket = byCat.get(product.category) ?? { brands: new Map<string, number>(), prices: [] as number[], n: 0 };
    bucket.brands.set(product.brand, (bucket.brands.get(product.brand) ?? 0) + 1);
    bucket.prices.push(product.price_inr);
    bucket.n += 1;
    byCat.set(product.category, bucket);
  }

  const out: CategoryElasticity[] = [];
  for (const [category, b] of byCat) {
    if (b.n < minPurchases) continue;
    let dominant: string | null = null;
    let maxCount = 0;
    for (const [brand, count] of [...b.brands].sort((x, y) => x[0].localeCompare(y[0]))) {
      if (count > maxCount) {
        maxCount = count;
        dominant = brand;
      }
    }
    const brandLoyalty = maxCount / b.n;
    const priceSpread = coeffOfVariation(b.prices);

    let verdict: ElasticityVerdict = 'mixed';
    if (brandLoyalty >= 0.8) verdict = 'brand_rigid';
    else if (priceSpread >= 0.18 && brandLoyalty < 0.6) verdict = 'price_flexible';

    out.push({
      category,
      purchases: b.n,
      brand_loyalty: brandLoyalty,
      dominant_brand: dominant,
      price_spread: priceSpread,
      verdict,
    });
  }
  return out.sort((a, b) => a.category.localeCompare(b.category));
}

function coeffOfVariation(xs: number[]): number {
  if (xs.length < 2) return 0;
  const mean = xs.reduce((s, x) => s + x, 0) / xs.length;
  if (mean === 0) return 0;
  const variance = xs.reduce((s, x) => s + (x - mean) ** 2, 0) / xs.length;
  return Math.sqrt(variance) / mean;
}
