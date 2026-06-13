import { describe, expect, it } from 'vitest';
import { buildAssociationModel } from '@/core/associations';
import type { Category, PurchaseEvent } from '@/core/types';
import { seedNow } from '@/core/time';
import { buildSeed } from '../data/build-seed';

const NOW = seedNow();
const DAY_MS = 86_400_000;

/** A purchase of `product` on the day `offset` days before NOW. */
function buy(product: string, category: Category, offset: number): PurchaseEvent {
  return {
    household_id: 'home_test',
    product_id: product,
    pack_units: 1,
    category,
    purchased_at: new Date(NOW.getTime() - offset * DAY_MS).toISOString(),
  };
}

describe('association model (co-purchase / "don\'t forget")', () => {
  it('groups same-day purchases into one basket', () => {
    const model = buildAssociationModel([
      buy('milk', 'milk', 2),
      buy('banana', 'fruit', 2), // same day → same basket
      buy('milk', 'milk', 5),
    ]);
    expect(model.basketCount).toBe(2);
  });

  it('suggests the item most co-bought with what is in the basket', () => {
    // milk + banana bought together 5 days; milk alone 1 day; 2 bread-only days
    // (so banana is NOT ubiquitous — base rate stays below the conditional).
    const events: PurchaseEvent[] = [];
    for (const off of [2, 5, 8, 11, 14]) {
      events.push(buy('milk', 'milk', off), buy('banana', 'fruit', off));
    }
    events.push(buy('milk', 'milk', 20)); // milk-only basket
    events.push(buy('bread', 'bread', 3), buy('bread', 'bread', 6)); // neither-item baskets
    const model = buildAssociationModel(events);

    const suggestions = model.suggest(['milk']);
    expect(suggestions[0]?.product_id).toBe('banana');
    expect(suggestions[0]?.trigger_product_id).toBe('milk');
    // P(banana | milk) = 5 baskets with both / 6 baskets with milk.
    expect(suggestions[0]?.confidence).toBeCloseTo(5 / 6, 6);
    expect(suggestions[0]?.support).toBe(5);
    // 8 baskets total, banana base rate 5/8 → lift = (5/6)/(5/8) = 1.33.
    expect(suggestions[0]?.lift).toBeCloseTo((5 / 6) / (5 / 8), 6);
  });

  it('never suggests an item already in the basket', () => {
    const events: PurchaseEvent[] = [];
    for (const off of [2, 5, 8]) {
      events.push(buy('milk', 'milk', off), buy('banana', 'fruit', off));
    }
    const model = buildAssociationModel(events);
    const suggestions = model.suggest(['milk', 'banana']);
    expect(suggestions.map((s) => s.product_id)).not.toContain('banana');
    expect(suggestions.map((s) => s.product_id)).not.toContain('milk');
  });

  it('ignores pairs below the support floor (noise)', () => {
    // banana co-bought with milk only once → below default minSupport 2.
    const events = [
      buy('milk', 'milk', 2),
      buy('milk', 'milk', 5),
      buy('milk', 'milk', 8),
      buy('banana', 'fruit', 2), // single co-occurrence
    ];
    const model = buildAssociationModel(events);
    expect(model.suggest(['milk'])).toHaveLength(0);
  });

  it('is deterministic — two builds suggest identically', () => {
    const events: PurchaseEvent[] = [];
    for (const off of [2, 5, 8, 11]) {
      events.push(buy('milk', 'milk', off), buy('banana', 'fruit', off), buy('bread', 'bread', off));
    }
    const a = buildAssociationModel(events).suggest(['milk']);
    const b = buildAssociationModel(events).suggest(['milk']);
    expect(a).toEqual(b);
  });

  it('surfaces banana when Priya has milk in her basket (seed integration)', () => {
    const seed = buildSeed();
    const priya = seed.order_history.filter((e) => e.household_id === 'home_priya');
    const model = buildAssociationModel(priya);
    const suggestions = model.suggest(['p-milk-mother-dairy-1l']);
    expect(suggestions.map((s) => s.product_id)).toContain('p-fruit-banana-6pc');
  });
});
