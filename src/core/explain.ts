// Deterministic explanation templates (§5.3 step 8). Filled from solver
// decisions — never free-form, never model-written.

import type { HouseholdIntelligence } from './intelligence';

export interface MissionLineFacts {
  slotLabel: string;
  servings?: number;
  budgetInr?: number;
  brand: string;
  timesBought: number;
  productId: string;
  category: string;
  intelligence?: HouseholdIntelligence;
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
  
  // Behavioral intelligence takes priority
  if (facts.intelligence) {
    const intel = facts.intelligence;
    
    // Occasion memory — strongest signal
    const signal = intel.occasion_memory.get(facts.productId);
    if (signal === 'always_add') {
      return `Your go-to for this occasion — ordered every time.`;
    }
    
    // Affinity score — purchase history
    const affinity = intel.affinity_scores.get(facts.productId);
    if (affinity && affinity > 0.8) {
      return `Ordered ${facts.timesBought}× by your household. Covers ${slot}.`;
    }
    
    // Substitution signal — revealed preference
    const wasChosen = intel.substitution_signals.find(s => s.chosen_product_id === facts.productId);
    if (wasChosen && wasChosen.count >= 2) {
      const rejectedName = wasChosen.rejected_product_id.split('_').slice(2).join(' ');
      return `Your household switched to ${facts.brand} from ${rejectedName} (${wasChosen.count}×). Covers ${slot}.`;
    }
    
    // Pantry awareness
    const pantry = intel.pantry_estimates.get(facts.category);
    if (pantry && pantry.estimated_stock_remaining > 0.6) {
      return `Added for the occasion — you may have some at home. Covers ${slot}.`;
    }
  }
  
  // Fallback to legacy explanation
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
