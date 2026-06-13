// Small presentational pieces for the draft basket: confidence chip, check
// badges, source tag, warn banner, completeness bar, and the Simulated label
// required on every simulated surface (invariant #7).
import { confidenceLevel } from '@/lib/format';
import type { CartChecks } from '@/core/types';

export function ConfidenceChip({ value }: { value: number }) {
  const level = confidenceLevel(value);
  const color =
    level === 'High'
      ? 'bg-emerald-100 text-emerald-800'
      : level === 'Medium'
        ? 'bg-amber-100 text-amber-800'
        : 'bg-stone-200 text-stone-700';
  return (
    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${color}`}>
      {level} confidence
    </span>
  );
}

export function SourceTag({ tag }: { tag: string }) {
  return (
    <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-medium text-sky-800">
      {tag}
    </span>
  );
}

const CHECK_LABELS: Record<keyof CartChecks, string> = {
  in_stock: 'stock',
  allergy_safe: 'allergy-safe',
  budget_fit: 'budget',
  fresh: 'fresh',
};

export function CheckBadges({ checks }: { checks: CartChecks }) {
  return (
    <div className="flex flex-wrap gap-1">
      {(Object.keys(CHECK_LABELS) as Array<keyof CartChecks>).map((key) => {
        const passed = checks[key];
        return (
          <span
            key={key}
            className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
              passed ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
            }`}
          >
            {passed ? '✓' : '✕'} {CHECK_LABELS[key]}
          </span>
        );
      })}
    </div>
  );
}

export function WarnBanner({ reason }: { reason: string }) {
  return (
    <div className="rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] text-amber-800">
      ⚠ {reason}
    </div>
  );
}

export function CompletenessBar({ pct }: { pct: number }) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs text-stone-500">
        <span>Mission completeness</span>
        <span>{pct}%</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-stone-200">
        <div
          className="h-full rounded-full bg-emerald-500 transition-all"
          style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
        />
      </div>
    </div>
  );
}

export function SimulatedLabel({ note }: { note?: string }) {
  return (
    <div className="rounded-md border border-dashed border-violet-300 bg-violet-50 px-2 py-1 text-[11px] font-medium text-violet-700">
      ⚙ Simulated{note ? ` — ${note}` : ''}
    </div>
  );
}
