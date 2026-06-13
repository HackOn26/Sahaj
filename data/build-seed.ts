// Assembles the full seed object from the deterministic generators. Used both
// by `npm run seed` (writes data/seed.json) and as an in-memory fallback when
// the app boots without a generated seed file.
import { SeedFile } from '../src/core/types';
import { seedNow } from '../src/core/time';
import { buildCatalogEnhanced } from './catalog';
import { buildHistoryFor, buildOrderHistory } from './history';
import { DEMO_HOUSEHOLD } from './household';
import { PERSONAS } from './personas';

export function buildSeed(): SeedFile {
  const now = seedNow();
  const personaHistory = PERSONAS.flatMap((p) =>
    buildHistoryFor(now, p.profile.household_id, p.specs),
  );
  const seed: SeedFile = {
    generated_at: now.toISOString(),
    seed_now: now.toISOString(),
    products: buildCatalogEnhanced(now),
    households: [DEMO_HOUSEHOLD, ...PERSONAS.map((p) => p.profile)],
    order_history: [...buildOrderHistory(now), ...personaHistory],
  };
  // Validate the whole artifact against the source-of-truth schema before use.
  return SeedFile.parse(seed);
}
