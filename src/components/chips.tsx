// Draft-basket presentational vocabulary. Defined once, reused everywhere.
// Confidence: high = green, medium = amber, low = grey. Checks: pass = green
// tick, fail = red. Source tags: one neutral pill, label differentiates.
import { Check, X, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { confidenceLevel } from '@/lib/format';
import { Badge } from '@/components/ui/badge';
import type { CartChecks } from '@/core/types';

const CONFIDENCE_STYLES = {
  High: { pill: 'bg-success-soft text-success', dot: 'bg-success' },
  Medium: { pill: 'bg-warning-soft text-warning', dot: 'bg-warning' },
  Low: { pill: 'bg-muted text-muted-foreground', dot: 'bg-muted-foreground' },
} as const;

export function ConfidenceChip({ value }: { value: number }) {
  const level = confidenceLevel(value);
  const style = CONFIDENCE_STYLES[level];
  return (
    <span
      className={cn('inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[11px] font-medium', style.pill)}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', style.dot)} />
      {level} confidence
    </span>
  );
}

export function SourceTag({ tag }: { tag: string }) {
  return <Badge variant="outline">{tag}</Badge>;
}

const CHECK_LABELS: Record<keyof CartChecks, string> = {
  in_stock: 'In stock',
  allergy_safe: 'Allergy-safe',
  budget_fit: 'Budget fit',
  fresh: 'Fresh',
};

export function CheckBadges({ checks }: { checks: CartChecks }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
      {(Object.keys(CHECK_LABELS) as Array<keyof CartChecks>).map((key) => {
        const passed = checks[key];
        return (
          <span key={key} className={cn('inline-flex items-center gap-1', passed ? 'text-success' : 'text-destructive')}>
            {passed ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
            <span className={passed ? 'text-muted-foreground' : 'text-destructive'}>{CHECK_LABELS[key]}</span>
          </span>
        );
      })}
    </div>
  );
}

export function WarnBanner({ reason }: { reason: string }) {
  return (
    <div className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning-soft px-2.5 py-1.5 text-[11px] text-warning">
      <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" />
      <span>{reason}</span>
    </div>
  );
}

export function CompletenessBar({ pct }: { pct: number }) {
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between text-[11px] text-muted-foreground">
        <span>Mission {pct}% covered</span>
      </div>
      <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-foreground transition-[width] duration-500 ease-out motion-reduce:transition-none"
          style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
        />
      </div>
    </div>
  );
}

export function SimulatedLabel({ note }: { note?: string }) {
  return (
    <div className="flex items-center gap-2">
      <Badge variant="outline" className="uppercase tracking-wider">
        Simulated
      </Badge>
      {note && <span className="text-[11px] text-muted-foreground">{note}</span>}
    </div>
  );
}
