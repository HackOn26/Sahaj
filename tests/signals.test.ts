import { describe, expect, it } from 'vitest';
import { deriveSignals, type SignalsInput } from '@/core/signals';
import type { InteractionEvent, Order, Product, PurchaseEvent } from '@/core/types';

const NOW = new Date('2026-06-15T12:00:00Z');
const DAY = 86_400_000;
const iso = (daysBack: number, hourUtc = 0) =>
  new Date(NOW.getTime() - daysBack * DAY - hourUtc * 3_600_000).toISOString();

const product = (id: string, category: string, price = 50, pack = 1): Product => ({
  product_id: id, name: id, category: category as Product['category'], brand: 'B', price_inr: price,
  need_slots: [], unit_size: '1', pack_units: pack, stock_at_store: 9, perishable: false,
  diet_tags: ['vegetarian'], allergen_tags: [], rating: 4, complaint_rate: 0.02,
});
const buy = (id: string, category: string, daysBack: number, pack = 1): PurchaseEvent => ({
  household_id: 'h', product_id: id, category: category as Product['category'], pack_units: pack, purchased_at: iso(daysBack),
});
const inter = (kind: InteractionEvent['kind'], daysBack: number, opts: Partial<InteractionEvent> = {}): InteractionEvent => ({
  household_id: 'h', kind, at: iso(daysBack, opts.at ? 0 : 0), ...opts,
});

function base(over: Partial<SignalsInput> = {}): SignalsInput {
  return {
    household_id: 'h', members: 2, now: NOW,
    purchases: [], skips: [], interactions: [], orders: [],
    products: [], ...over,
  };
}

describe('behavioural signals', () => {
  it('infers an elderly household from health staples + small size', () => {
    const products = [product('ors', 'ors'), product('tea', 'tea'), product('tiss', 'tissues')];
    const purchases = [buy('ors', 'ors', 3), buy('tea', 'tea', 5), buy('tiss', 'tissues', 7)];
    const s = deriveSignals(base({ members: 2, products, purchases }));
    expect(s.life_stage.label).toBe('elderly');
  });

  it('infers a family-with-kids household', () => {
    const products = [product('chips', 'chips'), product('milk', 'milk')];
    const purchases = [buy('chips', 'chips', 2), buy('milk', 'milk', 1)];
    const s = deriveSignals(base({ members: 4, products, purchases }));
    expect(s.life_stage.label).toBe('family_with_kids');
  });

  it('flags a declining diet when junk rises recently', () => {
    const products = [product('veg', 'vegetable'), product('chips', 'chips')];
    const purchases = [
      buy('veg', 'vegetable', 25), buy('veg', 'vegetable', 22), buy('veg', 'vegetable', 18), // fresh, prior window
      buy('chips', 'chips', 5), buy('chips', 'chips', 3), buy('chips', 'chips', 1), // junk, recent window
    ];
    const s = deriveSignals(base({ products, purchases }));
    expect(s.diet_quality.trend).toBe('declining');
  });

  it('detects a hosting spike as a one-off (not a new baseline)', () => {
    const products = [product('p', 'vegetable')];
    const line = { product_id: 'p', qty: 1, why: '', confidence: 1, channel: 'add' as const, checks: { in_stock: true, allergy_safe: true, budget_fit: true, fresh: true }, swaps: [] };
    const totals = { items: 0, delivery_fee: 0, handling_fee: 0, platform_fee: 0, payable: 100 };
    const small = (id: string, d: number, n: number): Order => ({ order_id: id, household_id: 'h', lines: Array(n).fill(line), totals, confirmed_at: iso(d) });
    const orders = [small('o1', 30, 3), small('o2', 24, 3), small('o3', 18, 3), small('o4', 12, 3), small('o5', 5, 12)];
    const purchases = [buy('p', 'vegetable', 5)];
    const s = deriveSignals(base({ orders, purchases, products }));
    expect(s.event_spike).not.toBeNull();
    expect(s.event_spike?.multiple).toBeGreaterThanOrEqual(2);
  });

  it('reads pay-cycle posture from the day of month', () => {
    expect(deriveSignals(base({ now: new Date('2026-06-03T00:00:00Z') })).pay_cycle.phase).toBe('flush');
    expect(deriveSignals(base({ now: new Date('2026-06-28T00:00:00Z') })).pay_cycle.phase).toBe('tight');
  });

  it('builds a doubt set from added-then-removed and an explorer score', () => {
    const interactions = [
      inter('add', 2, { product_id: 'x' }),
      inter('remove', 1, { product_id: 'x' }),
      inter('add', 1, { product_id: 'y' }),
    ];
    const products = [product('a', 'milk'), product('b', 'bread')];
    const purchases = [buy('a', 'milk', 3), buy('b', 'bread', 2)]; // both first-time → explorer 1
    const s = deriveSignals(base({ interactions, purchases, products }));
    expect(s.decision.doubt_set).toContain('x');
    expect(s.decision.explorer_score).toBe(1);
  });

  it('flags a late-night treat impulse as a stress-buy', () => {
    const interactions = [
      // 2 days back, at 01:00 UTC (late night), a chocolate add
      { household_id: 'h', kind: 'add' as const, product_id: 'choc', category: 'chocolate', at: '2026-06-13T01:00:00Z' },
    ];
    const s = deriveSignals(base({ interactions }));
    expect(s.stress_buy).not.toBeNull();
    expect(s.stress_buy?.items).toContain('choc');
  });

  it('does NOT flag a daytime staple add as a stress-buy', () => {
    const interactions = [inter('add', 1, { product_id: 'milk', category: 'milk' })];
    expect(deriveSignals(base({ interactions })).stress_buy).toBeNull();
  });
});
