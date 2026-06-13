'use client';

// "How Sahaj thinks" — a compact, collapsible explainability panel that names
// the deterministic engine steps in plain language and ties each to the live
// numbers already on the draft. The point is to make the invisible pipeline
// (pantry twin → Bayesian forecast → budget-true solver → co-purchase) legible
// to anyone reviewing a basket, without a wall of text.
import { useState } from 'react';
import { Boxes, ChevronDown, Coins, Sparkles, TrendingUp } from 'lucide-react';
import type { DraftBasket } from '@/core/types';
import { cn } from '@/lib/utils';

interface EngineStep {
  icon: typeof Boxes;
  label: string;
  detail: string;
  /** A live figure pulled from the current draft, when one is meaningful. */
  metric?: string;
}

interface EngineStepsProps {
  draft: DraftBasket;
  /** Number of co-purchase "don't forget" suggestions currently surfaced. */
  suggestionCount: number;
  /** Whether the basket budget was repaired to fit a cap. */
  budgetRepaired: boolean;
}

export function EngineSteps({ draft, suggestionCount, budgetRepaired }: EngineStepsProps) {
  const [open, setOpen] = useState(false);

  const lineCount = draft.lines?.length ?? 0;
  const haveCount = draft.have_already?.length ?? 0;
  const completeness = draft.completeness_pct ?? 0;

  const steps: EngineStep[] = [
    {
      icon: Boxes,
      label: 'Pantry twin',
      detail: 'EWMA consumption rate per SKU, learned from your order history — nothing typed.',
      metric: haveCount > 0 ? `${haveCount} already at home` : undefined,
    },
    {
      icon: TrendingUp,
      label: 'Run-out forecast',
      detail: 'Bayesian stockout windows decide what is due before your next likely shop.',
      metric: lineCount > 0 ? `${lineCount} item${lineCount === 1 ? '' : 's'} due` : undefined,
    },
    {
      icon: Coins,
      label: 'Budget-true solver',
      detail: 'Deterministic selection under diet, allergy, brand-lock and budget constraints.',
      metric: budgetRepaired ? 'repaired to fit cap' : `${completeness}% covered`,
    },
    {
      icon: Sparkles,
      label: 'Co-purchase',
      detail: 'Items you usually add alongside what is in the basket, surfaced as suggestions.',
      metric: suggestionCount > 0 ? `${suggestionCount} suggested` : undefined,
    },
  ];

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40"
      >
        <span className="flex min-w-0 items-center gap-2">
          <span
            className="grid h-6 w-6 shrink-0 place-items-center rounded-md"
            style={{ background: 'var(--brand-soft)', color: 'var(--brand)' }}
            aria-hidden
          >
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          <span className="t-h3">Why this basket</span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="hidden t-small t-subtle sm:inline">4 engine steps</span>
          <ChevronDown
            className={cn('h-4 w-4 text-muted-foreground transition-transform', open && 'rotate-180')}
            aria-hidden
          />
        </span>
      </button>

      {/* Always-visible pipeline summary — the breadcrumb of the engine */}
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 border-t border-border bg-secondary px-4 py-2.5">
        {steps.map((s, i) => (
          <span key={s.label} className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 t-small font-medium text-foreground">
              <s.icon className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
              {s.label}
            </span>
            {i < steps.length - 1 && <span className="t-small t-subtle" aria-hidden>→</span>}
          </span>
        ))}
      </div>

      {open && (
        <ul className="flex flex-col border-t border-border">
          {steps.map((s, i) => (
            <li
              key={s.label}
              className={cn('flex items-start gap-3 px-4 py-3', i > 0 && 'border-t border-border')}
            >
              <span
                className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground"
                aria-hidden
              >
                <s.icon className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                  <span className="t-h3">
                    <span className="mr-1.5 t-small font-medium t-subtle tabular-nums">{i + 1}</span>
                    {s.label}
                  </span>
                  {s.metric && (
                    <span
                      className="rounded-full px-2 py-0.5 t-small font-medium"
                      style={{ background: 'var(--brand-soft)', color: 'var(--brand-text)' }}
                    >
                      {s.metric}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 t-small t-muted leading-relaxed">{s.detail}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
