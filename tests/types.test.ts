import { describe, expect, it } from 'vitest';
import {
  CartLine,
  DraftBasket,
  HouseholdProfile,
  MissionSpec,
  Order,
  ParseFailed,
  Product,
  isParseFailed,
} from '@/core/types';

describe('domain schemas', () => {
  it('validates a HouseholdProfile and rejects a bad substitution policy', () => {
    const valid = {
      household_id: 'home_001',
      members: [{ user_id: 'a', name: 'A' }],
      diet: ['vegetarian'],
      allergies: ['peanut'],
      brand_locks: { milk: 'Amul Taaza' },
      substitution_policy: 'ask_before_substitute',
      monthly_budget_hint: 6000,
      category_criticality: { milk: 'high' },
      autopilot: { milk: 'prefill' },
    };
    expect(HouseholdProfile.safeParse(valid).success).toBe(true);
    expect(
      HouseholdProfile.safeParse({ ...valid, substitution_policy: 'nope' }).success,
    ).toBe(false);
  });

  it('applies the CartLine.channel default of "add"', () => {
    const parsed = CartLine.parse({
      product_id: 'p1',
      qty: 1,
      why: 'because',
      confidence: 0.9,
      checks: { in_stock: true, allergy_safe: true, budget_fit: true, fresh: true },
      swaps: [],
    });
    expect(parsed.channel).toBe('add');
  });

  it('rejects a Product with a non-enum category', () => {
    const bad = {
      product_id: 'p1',
      name: 'x',
      category: 'not_a_category',
      need_slots: [],
      brand: 'b',
      price_inr: 10,
      unit_size: '1',
      pack_units: 1,
      stock_at_store: 1,
      perishable: false,
      diet_tags: ['vegetarian'],
      allergen_tags: [],
      rating: 4,
      complaint_rate: 0,
    };
    expect(Product.safeParse(bad).success).toBe(false);
  });

  it('requires dietary array on a MissionSpec', () => {
    expect(
      MissionSpec.safeParse({
        occasion: 'movie_night',
        constraints: { dietary: [] },
        explicit_items: [],
        exclusions_from_rules: [],
        source: 'in_app_text',
      }).success,
    ).toBe(true);
  });

  it('recognizes a ParseFailed via the type guard', () => {
    const pf = ParseFailed.parse({
      kind: 'parse_failed',
      reason: 'unclear',
      clarify: 'What occasion?',
    });
    expect(isParseFailed(pf)).toBe(true);
    expect(isParseFailed({ kind: 'other' })).toBe(false);
  });

  it('round-trips a DraftBasket and Order through JSON', () => {
    const mission = MissionSpec.parse({
      occasion: 'movie_night',
      servings: 6,
      constraints: { budget_inr: 800, dietary: ['vegetarian'] },
      explicit_items: [],
      exclusions_from_rules: [],
      source: 'in_app_text',
    });
    const line = CartLine.parse({
      product_id: 'p1',
      qty: 2,
      why: 'covers snack',
      confidence: 0.8,
      checks: { in_stock: true, allergy_safe: true, budget_fit: true, fresh: true },
      swaps: [],
    });
    const totals = { items: 200, delivery_fee: 25, handling_fee: 10, platform_fee: 5, payable: 240 };
    const draft = DraftBasket.parse({
      household_id: 'home_001',
      mission,
      lines: [line],
      have_already: [],
      completeness_pct: 100,
      totals,
      created_at: new Date().toISOString(),
    });
    const roundTripped = DraftBasket.parse(JSON.parse(JSON.stringify(draft)));
    expect(roundTripped).toEqual(draft);

    const order = Order.parse({
      order_id: 'order_1',
      household_id: 'home_001',
      lines: [line],
      totals,
      confirmed_at: new Date().toISOString(),
    });
    expect(Order.parse(JSON.parse(JSON.stringify(order)))).toEqual(order);
  });
});
