'use client';

// #1 Trip-level prediction — the "you don't have to think about groceries until
// ~Thursday" card. Predicts the whole next shop (date + items) from purchase
// history, with #4's Bayesian run-out windows surfaced as honest ranges. Zero
// user input. If nothing is due soon it says so (a deliberate anti-engagement
// "you're stocked" message rather than nagging).
import { useEffect, useState } from 'react';
import { CalendarClock } from 'lucide-react';
import { api, type TripForecast } from '@/lib/client';
import { formatBestBefore } from '@/lib/format';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

function whenLabel(days: number): string {
  const d = Math.round(days);
  if (d <= 0) return 'today';
  if (d === 1) return 'tomorrow';
  return `in ~${d} days`;
}

function windowLabel(low: number, high: number): string {
  const lo = Math.max(0, Math.round(low));
  const hi = Math.max(lo, Math.round(high));
  if (lo === hi) return lo <= 0 ? 'now' : `~${lo}d`;
  return `${lo}–${hi}d`;
}

function dotClass(confidence: number): string {
  if (confidence >= 0.66) return 'bg-success';
  if (confidence >= 0.4) return 'bg-warning';
  return 'bg-muted-foreground';
}

interface TripForecastCardProps {
  /** Optional CTA — build the basket now (e.g. generate the digest). */
  onBuild?: () => void;
  buildDisabled?: boolean;
}

export function TripForecastCard({ onBuild, buildDisabled }: TripForecastCardProps) {
  const [trip, setTrip] = useState<TripForecast | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .getTrip()
      .then((t) => {
        if (!cancelled) setTrip(t);
      })
      .catch(() => {
        if (!cancelled) setTrip(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!trip) return null;

  // Nothing due soon → reassure, don't nag.
  if (trip.days_until === null || trip.item_count === 0) {
    return (
      <Card className="p-4">
        <div className="flex items-center gap-2 text-sm font-medium">
          <CalendarClock className="h-4 w-4 text-muted-foreground" />
          You&apos;re well stocked
        </div>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          Nothing is predicted to run low in the next few days — no shop needed yet. We&apos;ll
          tell you the moment that changes.
        </p>
      </Card>
    );
  }

  const top = trip.items.slice(0, 5);
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-medium">
          <CalendarClock className="h-4 w-4" />
          Next shop predicted
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">
          {trip.predicted_date ? formatBestBefore(trip.predicted_date) : ''}
        </span>
      </div>

      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
        About <span className="font-medium text-foreground">{whenLabel(trip.days_until)}</span> you&apos;ll
        want <span className="font-medium text-foreground">{trip.item_count}</span>
        {trip.item_count === 1 ? ' item' : ' items'} — predicted from your history, nothing typed.
      </p>

      <ul className="mt-3 space-y-1.5">
        {top.map((i) => (
          <li key={i.product_id} className="flex items-center justify-between gap-2 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass(i.confidence)}`}
                aria-hidden
                title={`${Math.round(i.confidence * 100)}% confidence`}
              />
              <span className="truncate">{i.name}</span>
            </span>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
              {windowLabel(i.days_low, i.days_high)}
            </span>
          </li>
        ))}
      </ul>

      {/* Honest-range caption + confidence legend */}
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border pt-2.5">
        <span className="text-[11px] text-muted-foreground">Bayesian forecast from your buying rhythm</span>
        <span className="ml-auto flex items-center gap-2 text-[10px] text-muted-foreground">
          <span className="flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden />
            high
          </span>
          <span className="flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-warning" aria-hidden />
            medium
          </span>
          <span className="flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground" aria-hidden />
            low
          </span>
        </span>
      </div>

      {onBuild && (
        <div className="mt-3">
          <Button size="sm" variant="outline" onClick={onBuild} disabled={buildDisabled}>
            Build this basket now
          </Button>
        </div>
      )}
    </Card>
  );
}
