// Deterministic explanation templates (§5.3 step 8). Filled from solver
// decisions — never free-form, never model-written.

export interface MissionLineFacts {
  slotLabel: string;
  servings?: number;
  budgetInr?: number;
  brand: string;
  timesBought: number;
}

// Human-readable names for the internal need-slot ids — UI copy never exposes
// system internals (governing rule).
const SLOT_DISPLAY: Record<string, string> = {
  snack_main: 'the main snack',
  snack_secondary: 'a side snack',
  beverage: 'drinks',
  dessert: 'dessert',
  disposables: 'plates & cups',
  ice: 'ice',
  bread_or_base: 'bread',
  dairy: 'dairy',
  spread: 'a spread',
  fruit: 'fruit',
  beverage_hot: 'a hot drink',
  hydration: 'hydration',
  thermometer: 'a thermometer',
  tissues: 'tissues',
  light_food: 'light food',
  sanitizer: 'sanitizer',
  instant_food: 'instant food',
  stationery: 'stationery',
  staple_main: 'the staple',
  vegetable: 'vegetables',
};

export function humanizeSlot(slotLabel: string): string {
  return SLOT_DISPLAY[slotLabel] ?? slotLabel.replace(/_/g, ' ');
}

export function explainMissionLine(facts: MissionLineFacts): string {
  const slot = humanizeSlot(facts.slotLabel);
  const parts: string[] = [];
  parts.push(
    facts.servings !== undefined ? `Covers ${slot} for ${facts.servings}.` : `Covers ${slot}.`,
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
  return `Running low — about ${days} ${days === 1 ? 'day' : 'days'} left, from your order history.`;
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
