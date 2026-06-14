// Wires the pure solver to the repositories and runtime config. Route handlers
// call this; it gathers inputs, runs solve(), and returns a DraftBasket.
import { solve, type SolveInput } from '@/core/solver';
import type { DraftBasket, MissionSpec } from '@/core/types';
import type { Repositories } from '@/core/repos';
import { HttpError } from './http';
import { servingSizeFor, occasionMultiplierFor } from './config';
import { loadHouseholdIntelligence } from './intelligence-loader';

export interface SolveOptions {
  explicitlyAddedIds?: string[];
  sourceTag?: string;
  userId?: string;
}

export async function solveMission(
  repos: Repositories,
  householdId: string,
  mission: MissionSpec,
  now: Date,
  options: SolveOptions = {},
): Promise<DraftBasket> {
  const profile = await repos.households.get(householdId);
  if (!profile) throw new HttpError(404, 'household not found');

  const [products, rules, pantry, purchases, intelligence] = await Promise.all([
    repos.catalog.listAll(),
    repos.rules.listByHousehold(householdId),
    repos.pantry.listByHousehold(householdId),
    repos.purchases.listByHousehold(householdId),
    loadHouseholdIntelligence(householdId, mission.occasion),
  ]);

  const input: SolveInput = {
    mission,
    profile,
    rules,
    pantry,
    products,
    purchases,
    servingSizeFor,
    occasionMultiplier: occasionMultiplierFor(mission.occasion),
    now,
    explicitlyAddedIds: options.explicitlyAddedIds,
    sourceTag: options.sourceTag,
    userId: options.userId,
    intelligence,
  };
  return solve(input);
}
