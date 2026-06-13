// Bridges the pure state engine to the repositories: recomputes a household's
// pantry from its purchase + skip history and persists the result. Called at
// boot and after every confirm/skip so the pantry twin stays current.
import { computeHouseholdPantry } from '@/core/state-engine';
import type { Category, PantryState } from '@/core/types';
import type { Repositories } from '@/core/repos';
import { cohortRateFor } from './config';

export async function recomputePantry(
  repos: Repositories,
  householdId: string,
  now: Date,
): Promise<PantryState[]> {
  const purchases = await repos.purchases.listByHousehold(householdId);
  const skips = await repos.skips.listByHousehold(householdId);

  const skipCounts: Record<string, number> = {};
  for (const s of skips) {
    skipCounts[s.product_id] = (skipCounts[s.product_id] ?? 0) + 1;
  }

  const states = computeHouseholdPantry({
    household_id: householdId,
    purchases,
    skipCounts,
    cohortRateFor: (category: Category) => cohortRateFor(category),
    now,
  });

  await repos.pantry.putMany(states);
  return states;
}
