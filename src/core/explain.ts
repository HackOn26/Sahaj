// Deterministic explanation templates (§5.3 step 8). Filled from solver
// decisions — never free-form, never model-written.

export interface MissionLineFacts {
  slotLabel: string;
  servings?: number;
  budgetInr?: number;
  brand: string;
  timesBought: number;
}

export function explainMissionLine(facts: MissionLineFacts): string {
  const parts: string[] = [];
  parts.push(
    facts.servings !== undefined
      ? `Covers ${facts.slotLabel} for ${facts.servings}.`
      : `Covers ${facts.slotLabel}.`,
  );
  if (facts.budgetInr !== undefined) {
    parts.push(`Fits ₹${facts.budgetInr}.`);
  }
  if (facts.timesBought > 0) {
    parts.push(`You bought ${facts.brand} ${facts.timesBought}×.`);
  }
  return parts.join(' ');
}

export function explainDigestLine(daysLeft: number): string {
  const days = Number.isFinite(daysLeft) ? Math.max(0, Math.round(daysLeft)) : 0;
  return `Running low — est. ${days} ${days === 1 ? 'day' : 'days'} left.`;
}

export function appendSwapRepair(
  base: string,
  fromName: string,
  toName: string,
  savedInr: number,
): string {
  return `${base} Swapped ${fromName}→${toName}, saved ₹${savedInr} to fit budget.`;
}

export function explainExplicitItem(itemLabel: string, sourceTag?: string): string {
  if (sourceTag) return `Added ${itemLabel} (${sourceTag}).`;
  return `Added ${itemLabel}.`;
}
