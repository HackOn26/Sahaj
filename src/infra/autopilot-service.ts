// Earned-autopilot service. Reads a household's purchase history + current
// autopilot constitution and returns per-category trust + recommended ladder
// moves. `applyGraduation` is the explicit user action that actually edits the
// constitution (invariant #6) — it is only ever reached via a user API call.
import { earnedAutopilot, type AutopilotTrust } from '@/core/autopilot';
import { AutopilotLevel } from '@/core/types';
import type { Repositories } from '@/core/repos';
import { HttpError } from './http';

export async function getEarnedAutopilot(
  repos: Repositories,
  householdId: string,
): Promise<{ trust: AutopilotTrust[] }> {
  const [profile, purchases, products] = await Promise.all([
    repos.households.get(householdId),
    repos.purchases.listByHousehold(householdId),
    repos.catalog.listAll(),
  ]);
  if (!profile) throw new HttpError(404, 'household not found');
  const trust = earnedAutopilot(purchases, products, profile.autopilot);
  return { trust };
}

/**
 * Apply one ladder move to the constitution. This IS the explicit user edit
 * permitted by invariant #6 — validate the level and persist.
 */
export async function applyGraduation(
  repos: Repositories,
  householdId: string,
  category: string,
  level: string,
): Promise<{ category: string; level: AutopilotLevel }> {
  const parsedLevel = AutopilotLevel.safeParse(level);
  if (!parsedLevel.success) throw new HttpError(400, `invalid autopilot level: ${level}`);
  if (!category.trim()) throw new HttpError(400, 'category required');

  const profile = await repos.households.get(householdId);
  if (!profile) throw new HttpError(404, 'household not found');

  const updated = {
    ...profile,
    autopilot: { ...profile.autopilot, [category]: parsedLevel.data },
  };
  await repos.households.put(updated);
  return { category, level: parsedLevel.data };
}
