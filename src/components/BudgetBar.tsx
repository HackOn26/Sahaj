'use client';

// P1.1 + S6 — the budget control. Shows payable against the mission cap, the
// real swap/drop the solver applied (from the draft's repair summary), and a
// draggable cap that re-runs the SAME deterministic solver (no new logic).
// On first mount with a repair the bar fills past the cap, then drops under it.
// Reduced-motion shows the end state directly.
import { useEffect, useRef, useState } from 'react';
import { ArrowDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { rupees } from '@/lib/format';
import type { BudgetRepair } from '@/core/types';

interface BudgetBarProps {
  budget: number;
  payable: number;
  repair?: BudgetRepair;
  onResolve: (budgetInr: number) => void;
  disabled: boolean;
}

const MIN = 500;
const MAX = 1000;
const STEP = 50;

export function BudgetBar({ budget, payable, repair, onResolve, disabled }: BudgetBarProps) {
  const scaleMax = Math.max(repair?.pre_payable ?? payable, budget, MAX) * 1.06;
  const pctOf = (v: number) => Math.min(100, (v / scaleMax) * 100);
  const capPct = pctOf(budget);
  const prePct = pctOf(repair?.pre_payable ?? payable);
  const postPct = pctOf(payable);

  const [width, setWidth] = useState(postPct);
  const didAnimate = useRef(false);
  const over = width > capPct + 0.5;

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduce && repair && !didAnimate.current) {
      didAnimate.current = true;
      setWidth(prePct); // fill past the cap…
      const id = window.setTimeout(() => setWidth(postPct), 750); // …then drop under
      return () => window.clearTimeout(id);
    }
    setWidth(postPct);
    return undefined;
  }, [postPct, prePct, repair]);

  // Local slider value for responsive dragging; debounced re-solve.
  const [cap, setCap] = useState(budget);
  const debounce = useRef<number | undefined>(undefined);
  useEffect(() => setCap(budget), [budget]);

  const onSlide = (value: number) => {
    setCap(value);
    if (debounce.current) window.clearTimeout(debounce.current);
    debounce.current = window.setTimeout(() => onResolve(value), 280);
  };

  const saved = repair ? Math.max(0, repair.pre_payable - payable) : 0;

  return (
    <div className="space-y-3 rounded-lg border border-border p-3.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">Budget</span>
        <span className="tabular-nums">
          {rupees(payable)} of {rupees(cap)}
        </span>
      </div>

      <div className="relative h-2 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={cn(
            'absolute left-0 top-0 h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none',
            over ? 'bg-destructive' : 'bg-success',
          )}
          style={{ width: `${width}%` }}
        />
        <div className="absolute top-0 h-full w-px bg-foreground/60" style={{ left: `${capPct}%` }} />
      </div>

      <div>
        <label htmlFor="budget-cap" className="sr-only">
          Budget cap
        </label>
        <input
          id="budget-cap"
          type="range"
          min={MIN}
          max={MAX}
          step={STEP}
          value={cap}
          disabled={disabled}
          onChange={(e) => onSlide(Number(e.target.value))}
          className="h-5 w-full cursor-pointer accent-foreground disabled:opacity-50"
        />
        <div className="flex justify-between text-[10px] text-muted-foreground tabular-nums">
          <span>₹{MIN}</span>
          <span>Drag to set your budget</span>
          <span>₹{MAX}</span>
        </div>
      </div>

      {repair && (repair.dropped.length > 0 || repair.swaps.length > 0) && (
        <div className="space-y-1 text-[11px] text-muted-foreground">
          {repair.dropped.map((d, i) => (
            <div key={`d${i}`} className="flex items-start gap-1.5">
              <ArrowDown className="mt-px h-3 w-3 shrink-0 text-success" />
              <span>Removed {d.name} to fit {rupees(budget)}.</span>
            </div>
          ))}
          {repair.swaps.map((s, i) => (
            <div key={`s${i}`} className="flex items-start gap-1.5">
              <ArrowDown className="mt-px h-3 w-3 shrink-0 text-success" />
              <span>Swapped {s.from_name} → {s.to_name}, saved {rupees(s.saved)}.</span>
            </div>
          ))}
          {saved > 0 && (
            <div className="pt-0.5 font-medium text-success">
              Adjusted −{rupees(saved)} to stay under budget.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
