// Budget pacing — how the household's month-to-date spend tracks against its
// monthly budget, plus the household's typical trip size. Every number is real
// (summed from confirmed orders), so the UI never fabricates a figure. Pure +
// deterministic: same orders + now → same pace.
import type { Order } from './types';

export type Pace = 'under' | 'on_track' | 'over';

export interface BudgetPace {
  monthly_budget: number;
  spent_this_month: number;
  /** spent / budget (can exceed 1). */
  pct_used: number;
  day_of_month: number;
  days_in_month: number;
  days_left: number;
  /** Budget × (day / days_in_month) — the on-pace spend for today. */
  expected_by_now: number;
  /** Straight-line projection of where the month ends at the current rate. */
  projected_month_end: number;
  pace: Pace;
  orders_this_month: number;
  /** Average payable across ALL the household's orders (their "usual trip"). */
  typical_trip: number;
}

function clampNonNeg(x: number): number {
  return x < 0 || Number.isNaN(x) ? 0 : x;
}

export function budgetPace(orders: Order[], monthlyBudget: number, now: Date): BudgetPace {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const dayOfMonth = now.getUTCDate();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

  let spent = 0;
  let ordersThisMonth = 0;
  let totalAll = 0;
  for (const o of orders) {
    const d = new Date(o.confirmed_at);
    totalAll += o.totals.payable;
    if (d.getUTCFullYear() === year && d.getUTCMonth() === month) {
      spent += o.totals.payable;
      ordersThisMonth += 1;
    }
  }

  const expectedByNow = monthlyBudget * (dayOfMonth / daysInMonth);
  const projected = dayOfMonth > 0 ? (spent / dayOfMonth) * daysInMonth : 0;
  const pace: Pace = spent > expectedByNow * 1.1 ? 'over' : spent < expectedByNow * 0.9 ? 'under' : 'on_track';

  return {
    monthly_budget: monthlyBudget,
    spent_this_month: Math.round(spent),
    pct_used: monthlyBudget > 0 ? spent / monthlyBudget : 0,
    day_of_month: dayOfMonth,
    days_in_month: daysInMonth,
    days_left: clampNonNeg(daysInMonth - dayOfMonth),
    expected_by_now: Math.round(expectedByNow),
    projected_month_end: Math.round(projected),
    pace,
    orders_this_month: ordersThisMonth,
    typical_trip: orders.length > 0 ? Math.round(totalAll / orders.length) : 0,
  };
}
