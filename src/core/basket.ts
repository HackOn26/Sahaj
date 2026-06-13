// Pure helpers for editing a DraftBasket (remove/swap) — recompute totals and
// completeness from the current lines. No I/O.
import { computeTotals } from './fees';
import { buildSlots, requiredSlotCount } from './missions/graph';
import type { DraftBasket, Totals } from './types';

export interface DraftAggregates {
  totals: Totals;
  completeness_pct: number;
}

export function recomputeAggregates(
  draft: DraftBasket,
  priceOf: (productId: string) => number,
): DraftAggregates {
  const itemsTotal = draft.lines.reduce(
    (sum, l) => sum + priceOf(l.product_id) * l.qty,
    0,
  );
  const totals = computeTotals(itemsTotal);

  const slots = buildSlots(draft.mission);
  const totalRequired = requiredSlotCount(slots);
  if (totalRequired === 0) {
    return { totals, completeness_pct: 100 };
  }
  const coveredSlotIds = new Set(
    draft.lines.map((l) => l.slot).filter((s): s is string => s !== undefined),
  );
  const coveredRequired = slots.filter((s) => s.required && coveredSlotIds.has(s.id)).length;
  return {
    totals,
    completeness_pct: Math.round((coveredRequired / totalRequired) * 100),
  };
}
