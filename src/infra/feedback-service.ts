// Feedback → FeedbackRule(s). The LLM extracts intent (category/brand hint),
// the deterministic resolver maps it to concrete SKUs from the household's
// purchase history (invariant #2: the model never names a product). An avoid
// rule on the household's bread brand drops it from the next digest/solve.
import type { LlmClient } from '@/core/llm';
import type { Repositories } from '@/core/repos';
import {
  type FeedbackExtraction,
  type FeedbackRule,
  type ParseFailed,
  type Product,
  type PurchaseEvent,
  isParseFailed,
} from '@/core/types';

function inferBrand(
  category: string,
  purchases: PurchaseEvent[],
  products: Product[],
): string | null {
  const productById = new Map(products.map((p) => [p.product_id, p]));
  const brandCounts = new Map<string, number>();
  for (const e of purchases) {
    const product = productById.get(e.product_id);
    if (!product || product.category !== category) continue;
    brandCounts.set(product.brand, (brandCounts.get(product.brand) ?? 0) + 1);
  }
  let best: string | null = null;
  let bestCount = -1;
  for (const [brand, count] of [...brandCounts.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (count > bestCount) {
      best = brand;
      bestCount = count;
    }
  }
  return best;
}

export function resolveFeedback(
  extraction: FeedbackExtraction,
  products: Product[],
  purchases: PurchaseEvent[],
  householdId: string,
  now: Date,
): FeedbackRule[] {
  const { category, brand: givenBrand } = extraction.target;
  const brand = givenBrand ?? (category ? inferBrand(category, purchases, products) : null);

  let targets: Product[];
  if (brand) {
    targets = products.filter((p) => (!category || p.category === category) && p.brand === brand);
  } else if (category) {
    // No brand resolvable — scope to the specific SKUs the household purchased.
    const purchasedInCategory = new Set(
      purchases
        .map((e) => products.find((p) => p.product_id === e.product_id))
        .filter((p): p is Product => p !== undefined && p.category === category)
        .map((p) => p.product_id),
    );
    targets = products.filter((p) => purchasedInCategory.has(p.product_id));
  } else {
    targets = [];
  }

  return targets.map((p) => ({
    household_id: householdId,
    product_id: p.product_id,
    rule: extraction.rule,
    reason: extraction.reason,
    severity: extraction.severity,
    scope: 'household',
    created_at: now.toISOString(),
  }));
}

export async function applyFeedback(
  repos: Repositories,
  llm: LlmClient,
  householdId: string,
  text: string,
  now: Date,
): Promise<FeedbackRule[] | ParseFailed> {
  const extraction = await llm.parseFeedback(text);
  if (isParseFailed(extraction)) return extraction;

  const [products, purchases] = await Promise.all([
    repos.catalog.listAll(),
    repos.purchases.listByHousehold(householdId),
  ]);
  const rules = resolveFeedback(extraction, products, purchases, householdId, now);
  for (const rule of rules) await repos.rules.add(rule);
  return rules;
}
