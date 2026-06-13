// Draft-basket presentational vocabulary — monochrome, restrained. Confidence
// reads as a filled/half/empty dot; checks as small marks; tags as hairline
// badges; the simulated label as a quiet uppercase tag. No bright colors.
import { Check, X, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { confidenceLevel } from '@/lib/format';
import { Badge } from '@/components/ui/badge';
import type { CartChecks } from '@/core/types';

export function ConfidenceChip({ value }: { value: number }) {
  const level = confidenceLevel(value);
  const fill = level === 'High' ? 'opacity-100' : level === 'Medium' ? 'opacity-50' : 'opacity-20';
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
      <span className={cn('h-1.5 w-1.5 rounded-full bg-foreground', fill)} />
      {level} confidence
    </span>
  );
}

export function SourceTag({ tag }: { tag: string }) {
  return <Badge variant="outline">{tag}</Badge>;
}

const CHECK_LABELS: Record<keyof CartChecks, string> = {
  in_stock: 'stock',
  allergy_safe: 'allergy-safe',
  budget_fit: 'budget',
  fresh: 'fresh',
};

export function CheckBadges({ checks }: { checks: CartChecks }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
      {(Object.keys(CHECK_LABELS) as Array<keyof CartChecks>).map((key) => {
        const passed = checks[key];
        return (
          <span
            key={key}
            className={cn('inline-flex items-center gap-1', passed ? 'text-muted-foreground' : 'text-destructive')}
          >
            {passed ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
            {CHECK_LABELS[key]}
          </span>
        );
      })}
    </div>
  );
}

export function WarnBanner({ reason }: { reason: string }) {
  return (
    <div className="flex items-start gap-2 rounded-md border border-border bg-muted px-2.5 py-1.5 text-[11px] text-foreground">
      <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0 text-destructive" />
      <span>{reason}</span>
    </div>
  );
}

export function CompletenessBar({ pct }: { pct: number }) {
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between text-[11px] text-muted-foreground">
        <span>Mission completeness</span>
        <span className="tabular-nums text-foreground">{pct}%</span>
      </div>
      <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-foreground transition-all"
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
