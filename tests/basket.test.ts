import { describe, expect, it } from 'vitest';
import type { Repositories } from '@/core/repos';
import {
  MemoryCatalogRepo,
  MemoryDraftRepo,
  MemoryHouseholdRepo,
  MemoryOrderRepo,
  MemoryPantryRepo,
  MemoryPurchaseEventRepo,
  MemoryRuleRepo,
  MemorySkipEventRepo,
} from '@/infra/memory/repos';
import { recomputePantry } from '@/infra/pantry-service';
import { generateDigest } from '@/infra/digest-service';
import { confirmDraft, removeLine, swapLine } from '@/infra/basket-service';
import { seedNow } from '@/core/time';
import { buildSeed } from '../data/build-seed';

const NOW = seedNow();
const HID = 'home_001';
const MILK = 'p-milk-amul-taaza-1l';
const BREAD = 'p-bread-harvest-gold-400g';

async function freshRepos(): Promise<Repositories> {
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
  };
  await repos.households.put(household);
  await recomputePantry(repos, HID, NOW);
  return repos;
}

describe('digest generation', () => {
  it('flags milk + bread as running low, tagged and channelled', async () => {
    const repos = await freshRepos();
    const draft = await generateDigest(repos, HID, NOW);
    const skus = draft.lines.map((l) => l.product_id);
    expect(skus).toContain(MILK);
    expect(skus).toContain(BREAD);
    expect(draft.mission.source).toBe('digest');
    for (const line of draft.lines) {
      expect(line.source_tag).toBe('running low');
      expect(line.why).toContain('Running low');
    }
    const milk = draft.lines.find((l) => l.product_id === MILK);
    expect(milk?.channel).toBe('add'); // milk autopilot = prefill
  });
});

describe('remove emits a skip and recomputes totals', () => {
  it('drops the line and records a skip event for digest lines', async () => {
    const repos = await freshRepos();
    const before = await generateDigest(repos, HID, NOW);
    const after = await removeLine(repos, HID, BREAD, NOW);
    expect(after.lines.map((l) => l.product_id)).not.toContain(BREAD);
    expect(after.totals.payable).toBeLessThan(before.totals.payable);
    const skips = await repos.skips.listByHousehold(HID);
    expect(skips.some((s) => s.product_id === BREAD)).toBe(true);
  });

  it('rejects removing a line that is not in the draft', async () => {
    const repos = await freshRepos();
    await generateDigest(repos, HID, NOW);
    await expect(removeLine(repos, HID, 'nope', NOW)).rejects.toThrow();
  });
});

describe('confirm is the only order path (invariant #1)', () => {
  it('stores an order, records purchases, restocks pantry, clears the draft', async () => {
    const repos = await freshRepos();
    await generateDigest(repos, HID, NOW);
    await removeLine(repos, HID, BREAD, NOW); // keep milk only

    const order = await confirmDraft(repos, HID, NOW);
    expect(order.order_id).toBeTruthy();
    expect(order.lines.map((l) => l.product_id)).toContain(MILK);

    const orders = await repos.orders.listByHousehold(HID);
    expect(orders).toHaveLength(1);

    // Draft cleared.
    expect(await repos.drafts.get(HID)).toBeNull();

    // Milk pantry restocked → stockout probability drops below the high θ (0.4).
    const milkPantry = await repos.pantry.get(HID, MILK);
    expect(milkPantry?.p_stockout_next_cycle).toBeLessThan(0.4);
  });

  it('the next digest excludes the just-bought milk', async () => {
    const repos = await freshRepos();
    await generateDigest(repos, HID, NOW);
    await removeLine(repos, HID, BREAD, NOW);
    await confirmDraft(repos, HID, NOW);

    const next = await generateDigest(repos, HID, NOW);
    expect(next.lines.map((l) => l.product_id)).not.toContain(MILK);
  });

  it('refuses to confirm when there is no draft', async () => {
    const repos = await freshRepos();
    await expect(confirmDraft(repos, HID, NOW)).rejects.toThrow();
  });

  it('refuses to confirm an empty basket', async () => {
    const repos = await freshRepos();
    await generateDigest(repos, HID, NOW);
    await removeLine(repos, HID, MILK, NOW);
    await removeLine(repos, HID, BREAD, NOW);
    await expect(confirmDraft(repos, HID, NOW)).rejects.toThrow();
  });
});

describe('autopilot off empties the digest for a category', () => {
  it('omits milk when its autopilot is off', async () => {
    const repos = await freshRepos();
    const profile = await repos.households.get(HID);
    if (!profile) throw new Error('no profile');
    await repos.households.put({
      ...profile,
      autopilot: { ...profile.autopilot, milk: 'off' },
    });
    const draft = await generateDigest(repos, HID, NOW);
    expect(draft.lines.map((l) => l.product_id)).not.toContain(MILK);
  });
});

describe('swap is policy-bounded', () => {
  it('swaps a bread line to an offered alternative', async () => {
    const repos = await freshRepos();
    const draft = await generateDigest(repos, HID, NOW);
    const breadLine = draft.lines.find((l) => l.product_id === BREAD);
    expect(breadLine).toBeDefined();
    const target = breadLine?.swaps[0]?.product_id;
    expect(target).toBeTruthy();
    if (!target) return;
    const after = await swapLine(repos, HID, BREAD, target, NOW);
    expect(after.lines.map((l) => l.product_id)).toContain(target);
    expect(after.lines.map((l) => l.product_id)).not.toContain(BREAD);
  });

  it('rejects a swap to a non-offered product', async () => {
    const repos = await freshRepos();
    await generateDigest(repos, HID, NOW);
    await expect(swapLine(repos, HID, BREAD, 'p-namkeen-haldiram-peanut-sev-200g', NOW)).rejects.toThrow();
  });
});
