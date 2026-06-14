import { describe, expect, it } from 'vitest';
import { budgetPace } from '@/core/budget-pace';
import type { Order, Totals } from '@/core/types';

const totals = (payable: number): Totals => ({
  items: payable, delivery_fee: 0, handling_fee: 0, platform_fee: 0, payable,
});
const order = (id: string, iso: string, payable: number): Order => ({
  order_id: id, household_id: 'h', lines: [], totals: totals(payable), confirmed_at: iso,
});

const NOW = new Date('2026-06-15T00:00:00Z'); // day 15 of a 30-day month

describe('budget pacing', () => {
  it('sums only the current month and tracks on-pace spend', () => {
    const orders = [
      order('o1', '2026-06-03T00:00:00Z', 1500),
      order('o2', '2026-06-12T00:00:00Z', 1500),
      order('o3', '2026-05-20T00:00:00Z', 4000), // last month — excluded from MTD
    ];
    const p = budgetPace(orders, 6000, NOW);
    expect(p.spent_this_month).toBe(3000);
    expect(p.orders_this_month).toBe(2);
    expect(p.expected_by_now).toBe(3000); // 6000 * 15/30
    expect(p.pace).toBe('on_track');
    expect(p.days_left).toBe(15);
  });

  it('flags over-pace and projects the month end', () => {
    const orders = [order('o1', '2026-06-02T00:00:00Z', 5000)]; // way ahead by day 15
    const p = budgetPace(orders, 6000, NOW);
    expect(p.pace).toBe('over');
    expect(p.projected_month_end).toBe(10000); // 5000 / 15 * 30
  });

  it('computes the typical trip across all orders', () => {
    const orders = [order('o1', '2026-06-02T00:00:00Z', 400), order('o2', '2026-05-02T00:00:00Z', 600)];
    expect(budgetPace(orders, 6000, NOW).typical_trip).toBe(500);
  });

  it('is safe with no orders', () => {
    const p = budgetPace([], 6000, NOW);
    expect(p.spent_this_month).toBe(0);
    expect(p.typical_trip).toBe(0);
    expect(p.pace).toBe('under');
  });
});
