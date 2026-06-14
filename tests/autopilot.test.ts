import { describe, expect, it } from 'vitest';
import { earnedAutopilot } from '@/core/autopilot';
import type { AutopilotLevel, Product, PurchaseEvent } from '@/core/types';

const product = (id: string, category: string, brand: string): Product => ({
  product_id: id, name: `${brand} ${category}`, category: category as Product['category'], brand,
  price_inr: 70, need_slots: [], unit_size: '1L', pack_units: 1, stock_at_store: 9,
  perishable: false, diet_tags: ['vegetarian'], allergen_tags: [], rating: 4, complaint_rate: 0.02,
});

const BASE = Date.UTC(2026, 3, 1); // 2026-04-01
const DAY = 86_400_000;
const buy = (id: string, category: string, dayOffset: number): PurchaseEvent => ({
  household_id: 'h', product_id: id, category: category as Product['category'], pack_units: 1,
  purchased_at: new Date(BASE + dayOffset * DAY).toISOString(),
});

const products = [product('m1', 'milk', 'Amul'), product('a1', 'atta', 'Aashirvaad')];

describe('earned autopilot — trust from cadence regularity', () => {
  it('promotes a regular, well-observed category toward prefill', () => {
    // milk bought every 3 days, 8 times → 7 even gaps → high regularity + coverage.
    const purchases = [0, 3, 6, 9, 12, 15, 18, 21].map((d) => buy('m1', 'milk', d));
    const current: Record<string, AutopilotLevel> = { milk: 'suggest' };
    const milk = earnedAutopilot(purchases, products, current).find((t) => t.category === 'milk');
    expect(milk).toBeDefined();
    expect(milk?.regularity).toBeGreaterThan(0.9);
    expect(milk?.recommended_level).toBe('prefill');
    expect(milk?.status).toBe('promote');
  });

  it('demotes an erratic category out of prefill', () => {
    // atta bought at wildly uneven gaps → low regularity → low trust.
    const purchases = [0, 1, 25, 26, 60].map((d) => buy('a1', 'atta', d));
    const current: Record<string, AutopilotLevel> = { atta: 'prefill' };
    const atta = earnedAutopilot(purchases, products, current).find((t) => t.category === 'atta');
    expect(atta).toBeDefined();
    expect(atta?.trust).toBeLessThan(0.6);
    expect(atta?.recommended_level).not.toBe('prefill');
    expect(atta?.status).toBe('demote');
  });

  it('holds (keeps learning) on thin evidence instead of jumping levels', () => {
    // Only 2 purchases → 1 gap → too little evidence to change anything.
    const purchases = [0, 3].map((d) => buy('m1', 'milk', d));
    const current: Record<string, AutopilotLevel> = { milk: 'suggest' };
    const milk = earnedAutopilot(purchases, products, current).find((t) => t.category === 'milk');
    expect(milk?.observations).toBe(1);
    expect(milk?.status).toBe('hold');
    expect(milk?.recommended_level).toBe('suggest'); // unchanged from current
  });

  it('does not demote a thin-data category to off', () => {
    // A single purchase (0 gaps) currently on prefill must not be revoked.
    const purchases = [buy('a1', 'atta', 0)];
    const current: Record<string, AutopilotLevel> = { atta: 'prefill' };
    const atta = earnedAutopilot(purchases, products, current).find((t) => t.category === 'atta');
    expect(atta?.status).toBe('hold');
    expect(atta?.recommended_level).toBe('prefill');
  });

  it('holds when the recommendation matches the current level', () => {
    const purchases = [0, 3, 6, 9, 12, 15, 18, 21].map((d) => buy('m1', 'milk', d));
    const current: Record<string, AutopilotLevel> = { milk: 'prefill' };
    const milk = earnedAutopilot(purchases, products, current).find((t) => t.category === 'milk');
    expect(milk?.status).toBe('hold');
  });

  it('is deterministic and sorts actionable categories first', () => {
    const purchases = [
      ...[0, 3, 6, 9, 12, 15, 18, 21].map((d) => buy('m1', 'milk', d)),
      ...[0, 1, 25, 26, 60].map((d) => buy('a1', 'atta', d)),
    ];
    const current: Record<string, AutopilotLevel> = { milk: 'prefill', atta: 'prefill' };
    const result = earnedAutopilot(purchases, products, current);
    // atta demotes (actionable) → sorts before milk (hold).
    expect(result[0]?.category).toBe('atta');
    expect(result.map((t) => t.status)).toEqual(['demote', 'hold']);
  });
});
