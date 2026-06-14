// "Households like yours" — a cohort collaborative recommender. We find
// households similar to the active one (same diet, similar size + budget band)
// and surface staple CATEGORIES that most of them keep stocked but the active
// household never buys. Cold-start friendly: works from category sets alone.
// Pure + deterministic.

export interface CohortMember {
  household_id: string;
  diet: string[];
  members: number;
  monthly_budget_hint: number;
  /** Distinct categories this household has purchased. */
  categories: Set<string>;
}

export interface CohortRecommendation {
  category: string;
  /** Fraction of SIMILAR households that buy this category (0..1). */
  cohort_share: number;
  similar_count: number;
  reason: string;
}

/** Similarity gate: same diet overlap + within a size band + budget band. */
function isSimilar(a: CohortMember, b: CohortMember): boolean {
  if (a.household_id === b.household_id) return false;
  const dietOverlap = a.diet.some((d) => b.diet.includes(d)) || (a.diet.length === 0 && b.diet.length === 0);
  const sizeClose = Math.abs(a.members - b.members) <= 2;
  const budgetClose = Math.abs(a.monthly_budget_hint - b.monthly_budget_hint) <= Math.max(2500, a.monthly_budget_hint * 0.6);
  return dietOverlap && sizeClose && budgetClose;
}

export function recommendFromCohort(
  active: CohortMember,
  all: CohortMember[],
  opts: { minShare?: number; limit?: number } = {},
): CohortRecommendation[] {
  const minShare = opts.minShare ?? 0.5;
  const limit = opts.limit ?? 5;
  const similar = all.filter((h) => isSimilar(active, h));
  if (similar.length === 0) return [];

  const counts = new Map<string, number>();
  for (const h of similar) {
    for (const cat of h.categories) {
      if (active.categories.has(cat)) continue; // they already buy it
      counts.set(cat, (counts.get(cat) ?? 0) + 1);
    }
  }

  const recs: CohortRecommendation[] = [];
  for (const [category, count] of counts) {
    const share = count / similar.length;
    if (share < minShare) continue;
    recs.push({
      category,
      cohort_share: share,
      similar_count: similar.length,
      reason: `${Math.round(share * 100)}% of households like yours keep ${category.replace(/_/g, ' ')} stocked`,
    });
  }
  return recs
    .sort((a, b) => b.cohort_share - a.cohort_share || a.category.localeCompare(b.category))
    .slice(0, limit);
}
