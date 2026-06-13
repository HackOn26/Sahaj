import { describe, expect, it } from 'vitest';
import {
  MemoryCatalogRepo,
  MemoryHouseholdRepo,
  MemoryPantryRepo,
  MemoryRuleRepo,
} from '@/infra/memory/repos';
import type { HouseholdProfile, PantryState, Product } from '@/core/types';

const product: Product = {
  product_id: 'p1',
  name: 'Test Milk',
  category: 'milk',
  need_slots: [],
  brand: 'Amul Taaza',
  price_inr: 72,
  unit_size: '1 L',
  pack_units: 1,
  stock_at_store: 10,
  perishable: true,
  diet_tags: ['vegetarian'],
  allergen_tags: ['milk'],
  rating: 4.5,
  complaint_rate: 0.01,
};

const household: HouseholdProfile = {
  household_id: 'home_001',
  members: [{ user_id: 'user_1', name: 'User' }],
  diet: ['vegetarian'],
  allergies: ['peanut'],
  brand_locks: { milk: 'Amul Taaza' },
  substitution_policy: 'ask_before_substitute',
  monthly_budget_hint: 6000,
  category_criticality: { milk: 'high' },
  autopilot: { milk: 'prefill' },
  society_mode: false,
};

describe('in-memory repositories', () => {
  it('reads back a stored household', async () => {
    const repo = new MemoryHouseholdRepo();
    await repo.put(household);
    const got = await repo.get('home_001');
    expect(got?.household_id).toBe('home_001');
    expect(await repo.get('missing')).toBeNull();
  });

  it('does not let callers mutate stored state in place', async () => {
    const repo = new MemoryHouseholdRepo();
    await repo.put(household);
    const got = await repo.get('home_001');
    expect(got).not.toBeNull();
    if (got) got.allergies.push('gluten');
    const again = await repo.get('home_001');
    expect(again?.allergies).toEqual(['peanut']);
  });

  it('catalog getMany returns only found products, cloned', async () => {
    const repo = new MemoryCatalogRepo([product]);
    const many = await repo.getMany(['p1', 'nope']);
    expect(many).toHaveLength(1);
    const first = many[0];
    expect(first).toBeDefined();
    if (first) first.price_inr = 9999;
    const fresh = await repo.get('p1');
    expect(fresh?.price_inr).toBe(72);
  });

  it('pantry upsert + listByHousehold round-trips', async () => {
    const repo = new MemoryPantryRepo();
    const state: PantryState = {
      household_id: 'home_001',
      sku: 'p1',
      est_stock_units: 0,
      consumption_rate_per_day: 0.5,
      rate_confidence: 0.9,
      last_observed: new Date().toISOString(),
      p_stockout_next_cycle: 1,
    };
    await repo.upsert(state);
    const list = await repo.listByHousehold('home_001');
    expect(list).toHaveLength(1);
    expect(list[0]?.sku).toBe('p1');
    expect(await repo.get('home_001', 'p1')).not.toBeNull();
  });

  it('rule repo scopes by household', async () => {
    const repo = new MemoryRuleRepo();
    await repo.add({
      household_id: 'home_001',
      product_id: 'p-bread-harvest-gold-400g',
      rule: 'avoid',
      reason: 'stale',
      severity: 'high',
      scope: 'household',
      created_at: new Date().toISOString(),
    });
    expect(await repo.listByHousehold('home_001')).toHaveLength(1);
    expect(await repo.listByHousehold('other')).toHaveLength(0);
  });
});
