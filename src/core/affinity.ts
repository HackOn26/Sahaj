// Purchase-history-derived indices shared by the solver, digest, and swap
// paths: how many times a SKU was bought (affinity) and the most-bought brand
// per category (the "usual" swap axis). Deterministic.
import type { Product, PurchaseEvent } from './types';

export interface AffinityIndex {
  timesBought: (productId: string) => number;
  mostBoughtBrand: (category: string) => string | null;
}

export function buildAffinityIndex(
  products: Product[],
  purchases: PurchaseEvent[],
): AffinityIndex {
  const productById = new Map(products.map((p) => [p.product_id, p]));
  const timesBoughtMap = new Map<string, number>();
  const brandCounts = new Map<string, Map<string, number>>();

  for (const e of purchases) {
    timesBoughtMap.set(e.product_id, (timesBoughtMap.get(e.product_id) ?? 0) + 1);
    const product = productById.get(e.product_id);
    if (!product) continue;
    const cat = brandCounts.get(product.category) ?? new Map<string, number>();
    cat.set(product.brand, (cat.get(product.brand) ?? 0) + 1);
    brandCounts.set(product.category, cat);
  }

  return {
    timesBought: (id: string): number => timesBoughtMap.get(id) ?? 0,
    mostBoughtBrand: (category: string): string | null => {
      const cat = brandCounts.get(category);
      if (!cat || cat.size === 0) return null;
      let best: string | null = null;
      let bestCount = -1;
      // Alphabetical brand order makes ties deterministic.
      for (const [brand, count] of [...cat.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
        if (count > bestCount) {
          best = brand;
          bestCount = count;
        }
      }
      return best;
    },
  };
}
