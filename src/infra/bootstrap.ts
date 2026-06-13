// Boots the in-memory repositories from the seed (CLAUDE.md §8). Reads the
// generated data/seed.json when present; otherwise builds the deterministic
// seed in memory so the app runs with zero setup. The pantry is derived from
// purchase history by the state engine — wired in M2.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Repositories } from '@/core/repos';
import { SeedFile, type SeedFile as SeedFileType } from '@/core/types';
import { seedNow } from '@/core/time';
import { buildSeed } from '../../data/build-seed';
import { recomputePantry } from './pantry-service';
import {
  MemoryCatalogRepo,
  MemoryDraftRepo,
  MemoryHouseholdRepo,
  MemoryOrderRepo,
  MemoryPantryRepo,
  MemoryPurchaseEventRepo,
  MemoryRuleRepo,
  MemorySkipEventRepo,
} from './memory/repos';

function loadSeed(): SeedFileType {
  try {
    const path = join(process.cwd(), 'data', 'seed.json');
    const raw = readFileSync(path, 'utf-8');
    const parsed: unknown = JSON.parse(raw);
    return SeedFile.parse(parsed);
  } catch {
    // No generated seed (or invalid) — build the deterministic seed in memory.
    return buildSeed();
  }
}

export async function createRepositories(): Promise<Repositories> {
  const seed = loadSeed();
  const households = new MemoryHouseholdRepo();
  for (const h of seed.households) await households.put(h);

  const repos: Repositories = {
    households,
    catalog: new MemoryCatalogRepo(seed.products),
    pantry: new MemoryPantryRepo(),
    rules: new MemoryRuleRepo(),
    orders: new MemoryOrderRepo(),
    drafts: new MemoryDraftRepo(),
    purchases: new MemoryPurchaseEventRepo(seed.order_history),
    skips: new MemorySkipEventRepo(),
  };

  // Derive the pantry twin from purchase history for every seeded household.
  const now = seedNow();
  for (const h of seed.households) {
    await recomputePantry(repos, h.household_id, now);
  }

  return repos;
}
