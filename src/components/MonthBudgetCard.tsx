'use client';

// "This month" — month-to-date spend vs the household budget, with a pace marker
// and the household's typical trip size. Every figure is summed from real
// confirmed orders (no fabricated numbers). A calm, single card for mobile.
import { useEffect, useState } from 'react';
import { Wallet } from 'lucide-react';
import { api, type BudgetPaceView } from '@/lib/client';

const PACE_COPY: Record<BudgetPaceView['pace'], { label: string; color: string }> = {
  under: { label: 'Comfortably under budget', color: 'var(--status-success-text)' },
  on_track: { label: 'On track for the month', color: 'var(--status-success-text)' },
  over: { label: 'Spending a little ahead of pace', color: 'var(--status-warning-text)' },
};

export function MonthBudgetCard() {
  const [b, setB] = useState<BudgetPaceView | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .getBudget()
      .then((d) => !cancelled && setB(d))
      .catch(() => {
        /* best-effort card; stay silent on failure */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!b || b.monthly_budget <= 0) return null;

  const usedPct = Math.min(100, Math.round(b.pct_used * 100));
  const expectedPct = Math.min(100, Math.round((b.expected_by_now / b.monthly_budget) * 100));
  const pace = PACE_COPY[b.pace];
  const barColor = b.pace === 'over' ? 'var(--status-warning-text)' : 'var(--status-success-text)';

  return (
    <div className="rounded-lg border border-border bg-card p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-md bg-muted text-foreground">
            <Wallet className="h-4 w-4" />
          </span>
          <div className="text-sm font-semibold leading-none">This month</div>
        </div>
        <div className="text-xs text-muted-foreground tabular-nums">{b.days_left} days left</div>
      </div>

      <div className="mt-3 flex items-baseline justify-between">
        <div className="text-lg font-semibold tabular-nums">
          ₹{b.spent_this_month.toLocaleString('en-IN')}
          <span className="ml-1 text-sm font-normal text-muted-foreground">
            of ₹{b.monthly_budget.toLocaleString('en-IN')}
          </span>
        </div>
        <div className="text-xs font-medium" style={{ color: pace.color }}>
          {pace.label}
        </div>
      </div>

      {/* Spend bar with an "on-pace by today" marker */}
      <div className="relative mt-2 h-2 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full" style={{ width: `${usedPct}%`, background: barColor }} />
        <div
          className="absolute top-0 h-full w-0.5 bg-foreground/50"
          style={{ left: `${expectedPct}%` }}
          title="on-pace by today"
          aria-hidden
        />
      </div>

      <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
        <span>{b.orders_this_month} orders so far</span>
        <span>Your typical trip ~₹{b.typical_trip.toLocaleString('en-IN')}</span>
      </div>
    </div>
  );
}
