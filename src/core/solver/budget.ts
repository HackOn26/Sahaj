// Budget repair (§5.3 step 5). Brings payable under budget by policy-allowed
// swaps (max savings, min utility loss) or — when the policy forbids auto-swaps
// — by dropping the lowest-utility optional slot. Stops when within budget or
// only required slots remain.
import { computeTotals } from '../fees';
import type { Product, SubstitutionPolicy } from '../types';

export interface RepairLine {
  slotId: string;
  required: boolean;
  product: Product;
  qty: number;
  utility: number;
  /** Filtered candidates for this slot (for cheaper swaps). */
  candidates: Product[];
}

export interface RepairApplied {
  slotId: string;
  fromId: string;
  toId: string;
  saved: number;
}

export interface RepairContext {
  budget: number | null;
  policy: SubstitutionPolicy;
  /** Utility of a candidate product if placed in a slot of given requiredness. */
  scoreOf: (product: Product, required: boolean) => number;
}

export interface RepairResult {
  lines: RepairLine[];
  repairs: RepairApplied[];
  droppedSlotIds: string[];
  withinBudget: boolean;
}

function itemsTotal(lines: RepairLine[]): number {
  return lines.reduce((sum, l) => sum + l.product.price_inr * l.qty, 0);
}

function payableOf(lines: RepairLine[]): number {
  return computeTotals(itemsTotal(lines)).payable;
}

function swapAllowed(from: Product, to: Product, policy: SubstitutionPolicy): boolean {
  switch (policy) {
    case 'exact_only':
    case 'ask_before_substitute':
      return false;
    case 'same_brand':
      return to.brand === from.brand;
    case 'cheaper_ok':
      return true;
  }
}

interface SwapCandidate {
  lineIndex: number;
  to: Product;
  saved: number;
  utilityLoss: number;
}

function bestSwap(lines: RepairLine[], ctx: RepairContext): SwapCandidate | null {
  let best: SwapCandidate | null = null;
  lines.forEach((line, lineIndex) => {
    for (const cand of line.candidates) {
      if (cand.product_id === line.product.product_id) continue;
      if (cand.price_inr >= line.product.price_inr) continue;
      if (!swapAllowed(line.product, cand, ctx.policy)) continue;
      const saved = (line.product.price_inr - cand.price_inr) * line.qty;
      const utilityLoss = line.utility - ctx.scoreOf(cand, line.required);
      const candidate: SwapCandidate = { lineIndex, to: cand, saved, utilityLoss };
      if (
        best === null ||
        candidate.saved > best.saved ||
        (candidate.saved === best.saved && candidate.utilityLoss < best.utilityLoss) ||
        (candidate.saved === best.saved &&
          candidate.utilityLoss === best.utilityLoss &&
          candidate.to.product_id.localeCompare(best.to.product_id) < 0)
      ) {
        best = candidate;
      }
    }
  });
  return best;
}

function lowestUtilityOptionalIndex(lines: RepairLine[]): number {
  let idx = -1;
  let bestUtil = Infinity;
  let bestId = '';
  lines.forEach((line, i) => {
    if (line.required) return;
    if (
      line.utility < bestUtil ||
      (line.utility === bestUtil && line.product.product_id.localeCompare(bestId) < 0)
    ) {
      bestUtil = line.utility;
      bestId = line.product.product_id;
      idx = i;
    }
  });
  return idx;
}

export function repairBudget(input: RepairLine[], ctx: RepairContext): RepairResult {
  let lines = [...input];
  const repairs: RepairApplied[] = [];
  const droppedSlotIds: string[] = [];

  if (ctx.budget === null) {
    return { lines, repairs, droppedSlotIds, withinBudget: true };
  }

  // Bound iterations defensively (each step swaps or drops one line).
  const maxSteps = input.length * 4 + 8;
  for (let step = 0; step < maxSteps; step += 1) {
    if (payableOf(lines) <= ctx.budget) break;

    const swap = bestSwap(lines, ctx);
    if (swap) {
      const line = lines[swap.lineIndex];
      if (line) {
        repairs.push({
          slotId: line.slotId,
          fromId: line.product.product_id,
          toId: swap.to.product_id,
          saved: swap.saved,
        });
        lines = lines.map((l, i) =>
          i === swap.lineIndex
            ? { ...l, product: swap.to, utility: ctx.scoreOf(swap.to, l.required) }
            : l,
        );
        continue;
      }
    }

    // No beneficial swap — drop the lowest-utility optional slot.
    const dropIdx = lowestUtilityOptionalIndex(lines);
    if (dropIdx < 0) break; // only required slots remain
    const dropped = lines[dropIdx];
    if (dropped) droppedSlotIds.push(dropped.slotId);
    lines = lines.filter((_, i) => i !== dropIdx);
  }

  return {
    lines,
    repairs,
    droppedSlotIds,
    withinBudget: payableOf(lines) <= ctx.budget,
  };
}
