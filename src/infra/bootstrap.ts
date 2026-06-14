// Boots the repositories. State is persisted to a disk-backed JSON store
// (data/.runtime/db.json) so households, orders, purchase history and pantry
// survive restarts — new households "stick" and confirmed orders accumulate.
// The catalog (large, read-only) is loaded from the seed each boot, not stored.
// On first boot the durable store is seeded from data/seed.json, including a
// generated order history per household. The same repo interfaces get a
// Postgres/AWS implementation later.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Repositories } from '@/core/repos';
import { SeedFile, type SeedFile as SeedFileType } from '@/core/types';
import { seedNow } from '@/core/time';
import { buildSeed } from '../../data/build-seed';
import { buildSeededOrders } from '../../data/orders';
import { recomputePantry } from './pantry-service';
import { MemoryCatalogRepo } from './memory/repos';
import { JsonDb, type DbData } from './disk/json-db';
import {
  DiskDraftRepo,
  DiskHouseholdRepo,
  DiskInteractionEventRepo,
  DiskOrderRepo,
  DiskPantryRepo,
  DiskPurchaseEventRepo,
  DiskRuleRepo,
  DiskSkipEventRepo,
} from './disk/repos';
import type { InteractionEvent } from '@/core/types';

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

const DB_PATH = join(process.cwd(), 'data', '.runtime', 'db.json');

export async function createRepositories(): Promise<Repositories> {
  const seed = loadSeed();

  // Load the durable store, or seed it on first boot.
  let db = await JsonDb.load(DB_PATH);
  if (!db) {
    // Seed the interaction stream from the routine purchase history (each past
    // buy = a digest-sourced "add"), so the behavioural signals have a baseline
    // to react against from the first boot.
    const seededInteractions: InteractionEvent[] = seed.order_history.map((e) => ({
      household_id: e.household_id,
      kind: 'add',
      product_id: e.product_id,
      category: e.category,
      source: 'digest',
      at: e.purchased_at,
    }));
    const data: DbData = {
      households: seed.households,
      pantry: [],
      rules: [],
      orders: buildSeededOrders(seed.order_history, seed.products),
      drafts: [],
      purchases: seed.order_history,
      skips: [],
      interactions: seededInteractions,
    };
    db = new JsonDb(DB_PATH, data);
    await db.save();
  }

  const repos: Repositories = {
    households: new DiskHouseholdRepo(db),
    catalog: new MemoryCatalogRepo(seed.products),
    pantry: new DiskPantryRepo(db),
    rules: new DiskRuleRepo(db),
    orders: new DiskOrderRepo(db),
    drafts: new DiskDraftRepo(db),
    purchases: new DiskPurchaseEventRepo(db),
    skips: new DiskSkipEventRepo(db),
    interactions: new DiskInteractionEventRepo(db),
  };

  // Pantry is derived: recompute the twin from the persisted purchase history
  // for every household on boot (cheap + deterministic; keeps it consistent
  // with any purchases added since last run).
  const now = seedNow();
  for (const h of db.data.households) {
    await recomputePantry(repos, h.household_id, now);
  }

  return repos;
}
