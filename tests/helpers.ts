// Shared test setup: a fresh in-memory Repositories built from the seed with
// the pantry derived. Not a test file (excluded by vitest's *.test.ts glob).
import type { Repositories } from '@/core/repos';
import {
  MemoryCatalogRepo,
  MemoryDraftRepo,
  MemoryHouseholdRepo,
  MemoryInteractionEventRepo,
  MemoryOrderRepo,
  MemoryPantryRepo,
  MemoryPurchaseEventRepo,
  MemoryRuleRepo,
  MemorySkipEventRepo,
} from '@/infra/memory/repos';
import { recomputePantry } from '@/infra/pantry-service';
import { seedNow } from '@/core/time';
import { buildSeed } from '../data/build-seed';

export const NOW = seedNow();
export const HID = 'home_001';

export async function freshRepos(): Promise<Repositories> {
  const seed = buildSeed();
  const household = seed.households[0];
  if (!household) throw new Error('seed has no household');
  const repos: Repositories = {
    households: new MemoryHouseholdRepo(),
    catalog: new MemoryCatalogRepo(seed.products),
    pantry: new MemoryPantryRepo(),
    rules: new MemoryRuleRepo(),
    orders: new MemoryOrderRepo(),
    drafts: new MemoryDraftRepo(),
    purchases: new MemoryPurchaseEventRepo(seed.order_history),
    skips: new MemorySkipEventRepo(),
    interactions: new MemoryInteractionEventRepo(),
  };
  await repos.households.put(household);
  await recomputePantry(repos, HID, NOW);
  return repos;
}
