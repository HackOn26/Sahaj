// Candidate filtering (§5.3 step 1). Hard gates: stock, diet, allergens,
// avoid-rules, brand locks, and perishable freshness. Allergen filtering here
// is the first half of the dual gate (the solver asserts the second half).
import type { Diet, HouseholdProfile, Product } from '../types';

export const FRESHNESS_EXCLUDE_DAYS = 3;
export const FRESHNESS_PENALTY_DAYS = 7;
const DAY_MS = 86_400_000;

export interface FilterContext {
  profile: HouseholdProfile;
  /** Required dietary tags every product must carry (mission ∪ household). */
  dietary: Diet[];
  /** product_ids under an avoid rule — never appear. */
  avoidIds: ReadonlySet<string>;
  now: Date;
}

export function daysUntilExpiry(product: Product, now: Date): number | null {
  if (!product.expiry_date) return null;
  return (new Date(product.expiry_date).getTime() - now.getTime()) / DAY_MS;
}

/**
 * Is a product acceptable for a household/mission that requires diet `d`?
 * Diet is a COMPATIBILITY relation, not literal tag equality: an eggetarian
 * eats vegetarian food plus eggs, a non-vegetarian eats anything, etc. The
 * catalog tags pure-veg items ['vegetarian'], vegan items ['vegetarian','vegan'],
 * and egg/meat items ['eggetarian','non_vegetarian'].
 */
export function dietAllows(d: Diet, tags: Diet[]): boolean {
  switch (d) {
    case 'vegan':
      return tags.includes('vegan');
    case 'vegetarian':
      return tags.includes('vegetarian');
    case 'jain':
      // No jain-specific tags in the catalog — treat as vegetarian-minimum.
      return tags.includes('jain') || tags.includes('vegetarian');
    case 'eggetarian':
      // Vegetarian food OR egg/non-veg items (the catalog can't split egg vs meat).
      return tags.includes('vegetarian') || tags.includes('eggetarian');
    case 'non_vegetarian':
      return true; // eats everything
  }
}

export function passesFilter(product: Product, ctx: FilterContext): boolean {
  if (product.stock_at_store <= 0) return false;

  // Diet: product must be compatible with every required diet (household ∪ mission).
  for (const d of ctx.dietary) {
    if (!dietAllows(d, product.diet_tags)) return false;
  }

  // Allergens: product allergens must be disjoint from household allergies.
  for (const allergen of product.allergen_tags) {
    if (ctx.profile.allergies.includes(allergen)) return false;
  }

  // Avoid rules.
  if (ctx.avoidIds.has(product.product_id)) return false;

  // Brand locks: locked category keeps only the locked brand.
  const lockedBrand = ctx.profile.brand_locks[product.category];
  if (lockedBrand && product.brand !== lockedBrand) return false;

  // Freshness: perishables expiring within the cutoff are excluded.
  if (product.perishable) {
    const days = daysUntilExpiry(product, ctx.now);
    if (days !== null && days < FRESHNESS_EXCLUDE_DAYS) return false;
  }

  return true;
}

export function filterCandidates(products: Product[], ctx: FilterContext): Product[] {
  return products.filter((p) => passesFilter(p, ctx));
}

export function buildDietary(profile: HouseholdProfile, missionDietary: Diet[]): Diet[] {
  const set = new Set<Diet>([...profile.diet, ...missionDietary]);
  return [...set];
}
