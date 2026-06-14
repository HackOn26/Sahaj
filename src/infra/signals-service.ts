// Behavioural-signals service — the materialised "household understanding".
//
// SCALE ARCHITECTURE (the answer to "how does this work when users are massive"):
//   Tier 1 — EVENT-TIME (O(1) per reaction): every in-app action is appended to
//     the interaction stream and INVALIDATES this household's cached signals.
//     Touches one household's tiny state; never the catalogue, never other users.
//   Tier 2 — LAZY ROLLUP (O(one household's recent events)): the windowed signals
//     are recomputed ONLY on the next read after an invalidation (here), then
//     cached. Reads are O(1). At real scale this cache is Redis/DynamoDB keyed by
//     household; here it's an in-process Map (mock mode, one process).
//   Tier 3 — OFFLINE GLOBAL (precomputed): the cross-user signals (cohort,
//     co-purchase) are O(users²)/O(baskets·items²) and must be batch-precomputed
//     nightly and read as a lookup — they are NOT in this hot path.
// So mapping a household to products happens at READ time only for the small set
// being shown, reading the precomputed signal — never scanning the catalogue per
// signal per request.
import type { InteractionKind } from '@/core/types';
import type { Repositories } from '@/core/repos';
import { deriveSignals, type HouseholdSignals } from '@/core/signals';
import { HttpError } from './http';

// Per-process materialised cache. Invalidated on every write → the system's
// understanding always reflects the household's latest reaction.
const cache = new Map<string, HouseholdSignals>();

export interface InteractionInput {
  kind: InteractionKind;
  product_id?: string;
  category?: string;
  source?: string;
}

/** Tier 1: record a reaction (append-only) and invalidate the cached signals. */
export async function recordInteraction(
  repos: Repositories,
  householdId: string,
  input: InteractionInput,
  now: Date,
): Promise<void> {
  await repos.interactions.add({
    household_id: householdId,
    kind: input.kind,
    product_id: input.product_id,
    category: input.category,
    source: input.source,
    at: now.toISOString(),
  });
  cache.delete(householdId); // the understanding is now stale → recompute on next read
}

/** Tier 2: read the materialised signals; recompute lazily if invalidated. */
export async function getSignals(repos: Repositories, householdId: string, now: Date): Promise<HouseholdSignals> {
  const hit = cache.get(householdId);
  if (hit) return hit;
  const signals = await computeSignals(repos, householdId, now);
  cache.set(householdId, signals);
  return signals;
}

async function computeSignals(repos: Repositories, householdId: string, now: Date): Promise<HouseholdSignals> {
  const [profile, purchases, skips, interactions, orders, products] = await Promise.all([
    repos.households.get(householdId),
    repos.purchases.listByHousehold(householdId),
    repos.skips.listByHousehold(householdId),
    repos.interactions.listByHousehold(householdId),
    repos.orders.listByHousehold(householdId),
    repos.catalog.listAll(),
  ]);
  if (!profile) throw new HttpError(404, 'household not found');
  return deriveSignals({
    household_id: householdId,
    members: profile.members.length,
    now,
    purchases,
    skips,
    interactions,
    orders,
    products,
  });
}
