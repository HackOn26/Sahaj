import { describe, expect, it } from 'vitest';
import {
  clamp01,
  computeHouseholdPantry,
  computePantryState,
  ewma,
  selectDigestCandidates,
} from '@/core/state-engine';
import { cohortRateFor } from '@/infra/config';
import type { Category, HouseholdProfile, PantryState, Product, PurchaseEvent } from '@/core/types';
import { seedNow } from '@/core/time';
import { buildSeed } from '../data/build-seed';
import { DEMO_HOUSEHOLD } from '../data/household';

const NOW = seedNow();
const DAY_MS = 86_400_000;

function purchasesAt(offsets: number[], packUnits: number, category: Category): PurchaseEvent[] {
  return offsets.map((off) => ({
    household_id: 'home_001',
    product_id: 'sku',
    pack_units: packUnits,
    category,
    purchased_at: new Date(NOW.getTime() - off * DAY_MS).toISOString(),
  }));
}

describe('ewma', () => {
  it('returns the only value for a single observation', () => {
    expect(ewma([0.5])).toBe(0.5);
  });
  it('weights recent observations more (alpha 0.5)', () => {
    expect(ewma([1, 1, 2])).toBeCloseTo(1.5, 6);
  });
  it('is constant over constant observations', () => {
    expect(ewma([0.5, 0.5, 0.5, 0.5])).toBeCloseTo(0.5, 6);
  });
});

describe('clamp01', () => {
  it('clamps to [0,1]', () => {
    expect(clamp01(-1)).toBe(0);
    expect(clamp01(2)).toBe(1);
    expect(clamp01(0.4)).toBe(0.4);
  });
});

describe('computePantryState', () => {
  it('uses the cohort default for a once-bought item (<3 gap observations)', () => {
    const state = computePantryState({
      household_id: 'home_001',
      sku: 'sku',
      category: 'paneer',
      purchases: purchasesAt([2], 1, 'paneer'),
      cohortRatePerDay: 0.1,
      skipCount: 0,
      now: NOW,
    });
    expect(state.consumption_rate_per_day).toBeCloseTo(0.1, 6);
  });

  it('still uses cohort default with 3 purchases (only 2 gaps)', () => {
    const state = computePantryState({
      household_id: 'home_001',
      sku: 'sku',
      category: 'milk',
      purchases: purchasesAt([6, 3, 0], 1, 'milk'),
      cohortRatePerDay: 0.5,
      skipCount: 0,
      now: NOW,
    });
    // gaps of 3 days would give 0.333 if computed; cohort 0.5 proves fallback.
    expect(state.consumption_rate_per_day).toBeCloseTo(0.5, 6);
  });

  it('computes an EWMA rate with >=3 gap observations', () => {
    const state = computePantryState({
      household_id: 'home_001',
      sku: 'sku',
      category: 'milk',
      purchases: purchasesAt([6, 4, 2, 0], 1, 'milk'),
      cohortRatePerDay: 9.9, // obviously wrong cohort — must be ignored
      skipCount: 0,
      now: NOW,
    });
    expect(state.consumption_rate_per_day).toBeCloseTo(0.5, 6);
  });

  it('a skip event lowers both rate (x0.85) and confidence (x0.9)', () => {
    const base = computePantryState({
      household_id: 'home_001',
      sku: 'sku',
      category: 'milk',
      purchases: purchasesAt([6, 4, 2, 0], 1, 'milk'),
      cohortRatePerDay: 0.5,
      skipCount: 0,
      now: NOW,
    });
    const skipped = computePantryState({
      household_id: 'home_001',
      sku: 'sku',
      category: 'milk',
      purchases: purchasesAt([6, 4, 2, 0], 1, 'milk'),
      cohortRatePerDay: 0.5,
      skipCount: 1,
      now: NOW,
    });
    expect(skipped.consumption_rate_per_day).toBeCloseTo(base.consumption_rate_per_day * 0.85, 6);
    expect(skipped.rate_confidence).toBeCloseTo(base.rate_confidence * 0.9, 6);
    expect(skipped.consumption_rate_per_day).toBeLessThan(base.consumption_rate_per_day);
  });

  it('floors estimated stock at 0 and reports p_stockout ~1 when depleted', () => {
    const state = computePantryState({
      household_id: 'home_001',
      sku: 'sku',
      category: 'milk',
      purchases: purchasesAt([10, 8, 6, 4, 2], 1, 'milk'), // every 2 days, last 2 days ago
      cohortRatePerDay: 0.5,
      skipCount: 0,
      now: NOW,
    });
    expect(state.est_stock_units).toBe(0);
    expect(state.p_stockout_next_cycle).toBeGreaterThan(0.8);
  });

  it('throws when called with no purchases', () => {
    expect(() =>
      computePantryState({
        household_id: 'home_001',
        sku: 'sku',
        category: 'milk',
        purchases: [],
        cohortRatePerDay: 0.5,
        skipCount: 0,
        now: NOW,
      }),
    ).toThrow();
  });
});

describe('state engine against seed data (§9 M2 AC)', () => {
  const seed = buildSeed();
  const skipCounts: Record<string, number> = {};
  const states = computeHouseholdPantry({
    household_id: 'home_001',
    purchases: seed.order_history,
    skipCounts,
    cohortRateFor: (category: Category) => cohortRateFor(category),
    now: NOW,
  });
  const bySku = new Map(states.map((s) => [s.sku, s]));

  it('milk p_stockout > 0.8', () => {
    const milk = bySku.get('p-milk-amul-taaza-1l');
    expect(milk).toBeDefined();
    expect(milk?.p_stockout_next_cycle).toBeGreaterThan(0.8);
  });

  it('detergent p_stockout in [0.3, 0.9]', () => {
    const det = bySku.get('p-detergent-surf-excel-1kg');
    expect(det).toBeDefined();
    expect(det?.p_stockout_next_cycle).toBeGreaterThanOrEqual(0.3);
    expect(det?.p_stockout_next_cycle).toBeLessThanOrEqual(0.9);
  });

  it('a once-bought item (paneer) falls back to its cohort default rate', () => {
    const paneer = bySku.get('p-paneer-amul-200g');
    expect(paneer?.consumption_rate_per_day).toBeCloseTo(cohortRateFor('paneer'), 6);
  });

  it('biryani-coverage SKUs are well stocked (p_stockout < 0.2)', () => {
    for (const sku of [
      'p-rice-india-gate-basmati-5kg',
      'p-oil-amul-ghee-1l',
      'p-curd-amul-400g',
      'p-paneer-amul-200g',
      'p-vegetable-onion-1kg',
      'p-vegetable-potato-1kg',
    ]) {
      expect(bySku.get(sku)?.p_stockout_next_cycle, sku).toBeLessThan(0.2);
    }
  });
});

describe('digest selection (§5.1 trigger)', () => {
  const seed = buildSeed();
  const states = computeHouseholdPantry({
    household_id: 'home_001',
    purchases: seed.order_history,
    skipCounts: {},
    cohortRateFor: (category: Category) => cohortRateFor(category),
    now: NOW,
  });

  it('includes low-stock milk + bread but not well-stocked staples', () => {
    const candidates = selectDigestCandidates(DEMO_HOUSEHOLD, states, seed.products);
    const skus = candidates.map((c) => c.product.product_id);
    expect(skus).toContain('p-milk-amul-taaza-1l');
    expect(skus).toContain('p-bread-harvest-gold-400g');
    expect(skus).not.toContain('p-detergent-surf-excel-1kg'); // p~0.57 < medium 0.6
    expect(skus).not.toContain('p-rice-india-gate-basmati-5kg'); // well stocked
  });

  it('marks prefill categories as "add" channel', () => {
    const candidates = selectDigestCandidates(DEMO_HOUSEHOLD, states, seed.products);
    const milk = candidates.find((c) => c.product.product_id === 'p-milk-amul-taaza-1l');
    expect(milk?.channel).toBe('add');
  });

  it('respects autopilot=off (category excluded entirely)', () => {
    const profile: HouseholdProfile = {
      ...DEMO_HOUSEHOLD,
      autopilot: { ...DEMO_HOUSEHOLD.autopilot, milk: 'off' },
    };
    const candidates = selectDigestCandidates(profile, states, seed.products);
    expect(candidates.map((c) => c.product.product_id)).not.toContain('p-milk-amul-taaza-1l');
  });

  it('respects autopilot=suggest (channel = suggest)', () => {
    const product: Product = {
      product_id: 'sku-suggest',
      name: 'Test Juice',
      category: 'juice',
      need_slots: [],
      brand: 'B',
      price_inr: 100,
      unit_size: '1 L',
      pack_units: 1,
      stock_at_store: 10,
      perishable: false,
      diet_tags: ['vegetarian', 'vegan'],
      allergen_tags: [],
      rating: 4,
      complaint_rate: 0.02,
    };
    const pantry: PantryState = {
      household_id: 'home_001',
      sku: 'sku-suggest',
      est_stock_units: 0,
      consumption_rate_per_day: 0.5,
      rate_confidence: 0.8,
      last_observed: NOW.toISOString(),
      p_stockout_next_cycle: 0.95,
    };
    const profile: HouseholdProfile = {
      ...DEMO_HOUSEHOLD,
      category_criticality: { ...DEMO_HOUSEHOLD.category_criticality, juice: 'high' },
      autopilot: { ...DEMO_HOUSEHOLD.autopilot, juice: 'suggest' },
    };
    const candidates = selectDigestCandidates(profile, [pantry], [product]);
    const found = candidates.find((c) => c.product.product_id === 'sku-suggest');
    expect(found?.channel).toBe('suggest');
  });

  it('respects the criticality threshold θ (low needs p>0.8)', () => {
    const product: Product = {
      product_id: 'sku-low',
      name: 'Test Chips',
      category: 'chips',
      need_slots: [],
      brand: 'B',
      price_inr: 50,
      unit_size: '90 g',
      pack_units: 1,
      stock_at_store: 10,
      perishable: false,
      diet_tags: ['vegetarian'],
      allergen_tags: [],
      rating: 4,
      complaint_rate: 0.02,
    };
    // p_stockout 0.7 — above medium (0.6) but below low (0.8); chips is low crit.
    const pantry: PantryState = {
      household_id: 'home_001',
      sku: 'sku-low',
      est_stock_units: 0.3,
      consumption_rate_per_day: 0.5,
      rate_confidence: 0.8,
      last_observed: NOW.toISOString(),
      p_stockout_next_cycle: 0.7,
    };
    const profile: HouseholdProfile = {
      ...DEMO_HOUSEHOLD,
      autopilot: { ...DEMO_HOUSEHOLD.autopilot, chips: 'prefill' },
    };
    const candidates = selectDigestCandidates(profile, [pantry], [product]);
    expect(candidates.map((c) => c.product.product_id)).not.toContain('sku-low');
  });
});
