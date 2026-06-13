// Swap lattice (§5.3 step 6): up to 3 policy-bounded alternatives per line
// along the axes cheaper / premium / usual / bigger_pack. Deterministic
// selection so the golden basket's swaps are stable.
import type { Product, SubstitutionPolicy, Swap, SwapAxis } from '../types';

export interface SwapContext {
  policy: SubstitutionPolicy;
  qty: number;
  timesBought: (productId: string) => number;
  mostBoughtBrand: (category: string) => string | null;
}

const MAX_SWAPS = 3;

function byId(a: Product, b: Product): number {
  return a.product_id.localeCompare(b.product_id);
}

function pickCheaper(chosen: Product, candidates: Product[]): Product | null {
  const cheaper = candidates
    .filter((c) => c.price_inr < chosen.price_inr)
    .sort((a, b) => a.price_inr - b.price_inr || byId(a, b));
  return cheaper[0] ?? null;
}

function pickPremium(chosen: Product, candidates: Product[]): Product | null {
  const premium = candidates
    .filter((c) => c.price_inr > chosen.price_inr)
    .sort((a, b) => b.rating - a.rating || a.price_inr - b.price_inr || byId(a, b));
  return premium[0] ?? null;
}

function pickUsual(chosen: Product, candidates: Product[], ctx: SwapContext): Product | null {
  const brand = ctx.mostBoughtBrand(chosen.category);
  if (!brand || brand === chosen.brand) return null;
  const usual = candidates
    .filter((c) => c.brand === brand)
    .sort(
      (a, b) =>
        ctx.timesBought(b.product_id) - ctx.timesBought(a.product_id) ||
        a.price_inr - b.price_inr ||
        byId(a, b),
    );
  return usual[0] ?? null;
}

function pickBiggerPack(chosen: Product, candidates: Product[]): Product | null {
  const bigger = candidates
    .filter((c) => c.brand === chosen.brand && c.pack_units > chosen.pack_units)
    .sort((a, b) => a.pack_units - b.pack_units || a.price_inr - b.price_inr || byId(a, b));
  return bigger[0] ?? null;
}

function policyAllows(chosen: Product, candidate: Product, policy: SubstitutionPolicy): boolean {
  switch (policy) {
    case 'exact_only':
      return false;
    case 'same_brand':
      return candidate.brand === chosen.brand;
    case 'cheaper_ok':
    case 'ask_before_substitute':
      return true;
  }
}

/** Compute up to 3 deterministic, policy-allowed swaps for a chosen line. */
export function computeSwaps(
  chosen: Product,
  slotCandidates: Product[],
  ctx: SwapContext,
): Swap[] {
  if (ctx.policy === 'exact_only') return [];

  const others = slotCandidates.filter((c) => c.product_id !== chosen.product_id);
  const byAxis: Array<{ axis: SwapAxis; product: Product | null }> = [
    { axis: 'cheaper', product: pickCheaper(chosen, others) },
    { axis: 'premium', product: pickPremium(chosen, others) },
    { axis: 'usual', product: pickUsual(chosen, others, ctx) },
    { axis: 'bigger_pack', product: pickBiggerPack(chosen, others) },
  ];

  const swaps: Swap[] = [];
  const seen = new Set<string>();
  for (const { axis, product } of byAxis) {
    if (!product) continue;
    if (seen.has(product.product_id)) continue;
    if (!policyAllows(chosen, product, ctx.policy)) continue;
    seen.add(product.product_id);
    swaps.push({
      product_id: product.product_id,
      axis,
      delta_inr: Math.round((product.price_inr - chosen.price_inr) * ctx.qty),
    });
    if (swaps.length >= MAX_SWAPS) break;
  }
  return swaps;
}
