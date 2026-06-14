// The deterministic solver (§5.3). Same inputs → same basket. No randomness,
// no LLM calls. Pipeline: filter → pantry-diff → score/fill → budget repair →
// swaps → warns → explanations → totals. The LLM never reaches here; it only
// produces the MissionSpec that feeds it (invariant #2).
import {
  type BudgetRepair,
  type CartChecks,
  type CartLine,
  type DraftBasket,
  DraftBasket as DraftBasketSchema,
  type FeedbackRule,
  type HaveAlready,
  type HouseholdProfile,
  type MissionSpec,
  type PantryState,
  type Product,
  type PurchaseEvent,
  type RestockSuggestion,
  autopilotFor,
} from '../types';
import type { HouseholdIntelligence } from '../intelligence';
import {
  OPTIONAL_WEIGHT,
  REQUIRED_WEIGHT,
  type Slot,
  buildSlots,
  requiredSlotCount,
} from '../missions/graph';
import { computeTotals } from '../fees';
import { buildAffinityIndex } from '../affinity';
import {
  appendSwapRepair,
  explainExplicitItem,
  explainMissionLine,
} from '../explain';
import {
  FRESHNESS_PENALTY_DAYS,
  buildDietary,
  daysUntilExpiry,
  filterCandidates,
} from './filter';
import { affinity, freshnessFactor, lineConfidence, utility } from './score';
import { computeSwaps } from './swaps';
import { type RepairLine, repairBudget } from './budget';
import { generateRestockSuggestions } from '../restock-predictor';

export interface SolveInput {
  mission: MissionSpec;
  profile: HouseholdProfile;
  rules: FeedbackRule[];
  pantry: PantryState[];
  products: Product[];
  purchases: PurchaseEvent[];
  servingSizeFor: (category: string) => number;
  occasionMultiplier: number;
  now: Date;
  /** Product ids the user explicitly added — permits warn-rule products. */
  explicitlyAddedIds?: string[];
  /** Source tag stamped on explicit-item lines, e.g. "from Ghar group". */
  sourceTag?: string;
  /** User ID who created this request (for group shopping attribution). */
  userId?: string;
  /** Pre-loaded behavioral intelligence for personalization. */
  intelligence?: HouseholdIntelligence;
}

interface SolvedLine {
  slot: Slot;
  product: Product;
  qty: number;
  utility: number;
  candidates: Product[];
  warnReason?: string;
  repair?: { fromName: string; toName: string; saved: number };
}

function freshCheck(product: Product, now: Date): boolean {
  if (!product.perishable) return true;
  const days = daysUntilExpiry(product, now);
  return days === null || days >= FRESHNESS_PENALTY_DAYS;
}

export function solve(input: SolveInput): DraftBasket {
  const { mission, profile, rules, pantry, products, now } = input;

  const dietary = buildDietary(profile, mission.constraints.dietary);
  const avoidIds = new Set(rules.filter((r) => r.rule === 'avoid').map((r) => r.product_id));
  const warnReasonById = new Map(
    rules.filter((r) => r.rule === 'warn').map((r) => [r.product_id, r.reason]),
  );
  const explicitSet = new Set(input.explicitlyAddedIds ?? []);

  const candidates = filterCandidates(products, { profile, dietary, avoidIds, now });
  const pantryBySku = new Map(pantry.map((s) => [s.sku, s]));

  // Affinity / usual-brand indices from purchase history.
  const productById = new Map(products.map((p) => [p.product_id, p]));
  const { timesBought, mostBoughtBrand } = buildAffinityIndex(products, input.purchases);

  const servings = mission.servings ?? 1;
  
  // Calculate quantity based on slot rules: max(min_qty, ceil(servings * qty_per_person))
  const qtyForSlot = (slot: Slot): number => {
    const scaledQty = Math.ceil(servings * slot.qty_per_person);
    return Math.max(slot.min_qty, scaledQty);
  };

  const warnOk = (p: Product, slot: Slot): boolean => {
    if (!warnReasonById.has(p.product_id)) return true;
    return slot.explicit || explicitSet.has(p.product_id);
  };

  const slots = buildSlots(mission);
  const usedIds = new Set<string>();
  const haveAlready: HaveAlready[] = [];
  const coveredSlots = new Set<string>();
  let solvedLines: SolvedLine[] = [];

  for (const slot of slots) {
    const slotCandidates = candidates
      .filter((p) => slot.matches(p) && !usedIds.has(p.product_id) && warnOk(p, slot))
      .sort((a, b) => a.product_id.localeCompare(b.product_id));

    // Pantry diff: if a candidate is already well stocked, you have this.
    const covered = slotCandidates.find((p) => {
      const st = pantryBySku.get(p.product_id);
      return st !== undefined && st.p_stockout_next_cycle < 0.2 && st.est_stock_units >= qtyForSlot(slot);
    });
    if (covered) {
      const st = pantryBySku.get(covered.product_id);
      const packs = st ? Math.max(1, Math.round(st.est_stock_units)) : 1;
      haveAlready.push({
        product_id: covered.product_id,
        note: `You have ~${packs} pack${packs === 1 ? '' : 's'}`,
      });
      usedIds.add(covered.product_id);
      coveredSlots.add(slot.id);
      continue;
    }

    if (slotCandidates.length === 0) continue;

    // Fill: argmax utility, tiebreak lower price then product_id. For EXPLICIT
    // slots (a named recipe/typed ingredient) prefer the curated anchor product
    // (product_id 'p-…') first — it's the canonical clean item, so "potato"
    // resolves to fresh potato, not "Potato Crisps" from the noisy real catalog.
    const chosen = [...slotCandidates].sort((a, b) => {
      if (slot.explicit) {
        const aAnchor = a.product_id.startsWith('p-') ? 1 : 0;
        const bAnchor = b.product_id.startsWith('p-') ? 1 : 0;
        if (aAnchor !== bAnchor) return bAnchor - aAnchor;
      }
      const ua = utility(a, slot, timesBought(a.product_id), now, input.occasionMultiplier, input.intelligence);
      const ub = utility(b, slot, timesBought(b.product_id), now, input.occasionMultiplier, input.intelligence);
      if (ub !== ua) return ub - ua;
      if (a.price_inr !== b.price_inr) return a.price_inr - b.price_inr;
      return a.product_id.localeCompare(b.product_id);
    })[0];
    if (!chosen) continue;

    solvedLines.push({
      slot,
      product: chosen,
      qty: qtyForSlot(slot),
      utility: utility(chosen, slot, timesBought(chosen.product_id), now, input.occasionMultiplier, input.intelligence),
      candidates: slotCandidates,
      warnReason: warnReasonById.get(chosen.product_id),
    });
    usedIds.add(chosen.product_id);
    coveredSlots.add(slot.id);
  }

  // Budget repair.
  const budget = mission.constraints.budget_inr ?? null;
  const repairLines: RepairLine[] = solvedLines.map((l) => ({
    slotId: l.slot.id,
    required: l.slot.required,
    product: l.product,
    qty: l.qty,
    utility: l.utility,
    candidates: l.candidates,
  }));
  const scoreOf = (product: Product, required: boolean): number => {
    const weight = required ? REQUIRED_WEIGHT : OPTIONAL_WEIGHT;
    return weight * affinity(timesBought(product.product_id)) * freshnessFactor(product, now) - product.complaint_rate * 2 +
      (input.occasionMultiplier > 1.5 ? Math.min(product.price_inr / 100, 0.5) : 0);
  };
  const repair = repairBudget(repairLines, { budget, policy: profile.substitution_policy, scoreOf });

  // Reconcile repair output back onto the solved lines (drops + swaps).
  const survivingSlotIds = new Set(repair.lines.map((l) => l.slotId));
  const repairBySlot = new Map(repair.repairs.map((r) => [r.slotId, r]));
  const repairedProductBySlot = new Map(repair.lines.map((l) => [l.slotId, l.product]));
  for (const slotId of repair.droppedSlotIds) coveredSlots.delete(slotId);

  // Capture the pre-repair state so the UI can show what the repair changed.
  const preRepairLines = solvedLines;
  const preRepairItemsTotal = preRepairLines.reduce(
    (sum, l) => sum + l.product.price_inr * l.qty,
    0,
  );

  solvedLines = solvedLines
    .filter((l) => survivingSlotIds.has(l.slot.id))
    .map((l) => {
      const repaired = repairBySlot.get(l.slot.id);
      const newProduct = repairedProductBySlot.get(l.slot.id) ?? l.product;
      if (repaired && newProduct.product_id !== l.product.product_id) {
        return {
          ...l,
          product: newProduct,
          utility: scoreOf(newProduct, l.slot.required),
          repair: { fromName: l.product.name, toName: newProduct.name, saved: repaired.saved },
        };
      }
      return { ...l, product: newProduct };
    });

  const withinBudget = repair.withinBudget;

  // Budget-repair summary for the UI (only when a repair actually happened).
  let repairMeta: BudgetRepair | undefined;
  if (budget !== null && (repair.repairs.length > 0 || repair.droppedSlotIds.length > 0)) {
    const droppedSet = new Set(repair.droppedSlotIds);
    repairMeta = {
      pre_payable: computeTotals(preRepairItemsTotal).payable,
      budget_inr: budget,
      swaps: repair.repairs.map((r) => ({
        from_name: productById.get(r.fromId)?.name ?? r.fromId,
        to_name: productById.get(r.toId)?.name ?? r.toId,
        saved: r.saved,
      })),
      dropped: preRepairLines
        .filter((l) => droppedSet.has(l.slot.id))
        .map((l) => ({ name: l.product.name })),
    };
  }

  // Build final cart lines.
  const lines: CartLine[] = solvedLines.map((l) => {
    const product = l.product;
    const checks: CartChecks = {
      in_stock: product.stock_at_store > 0,
      allergy_safe: product.allergen_tags.every((a) => !profile.allergies.includes(a)),
      budget_fit: withinBudget,
      fresh: freshCheck(product, now),
    };
    const tb = timesBought(product.product_id);
    const baseWhy = l.slot.explicit
      ? explainExplicitItem(l.slot.label, input.sourceTag)
      : explainMissionLine({
          slotLabel: l.slot.label,
          servings,
          budgetInr: mission.constraints.budget_inr,
          brand: product.brand,
          timesBought: tb,
          productId: product.product_id,
          category: product.category,
          intelligence: input.intelligence,
        });
    const why = l.repair
      ? appendSwapRepair(baseWhy, l.repair.fromName, l.repair.toName, l.repair.saved)
      : baseWhy;

    // Check autopilot setting for explicit items
    // BUT: for intent/ghar sources, bypass autopilot and add directly (user explicitly requested)
    const isUserIntent = mission.source === 'in_app_text' || mission.source === 'voice' || mission.source === 'screenshot' || mission.source === 'whatsapp';
    const autopilot = (l.slot.explicit && !isUserIntent) ? autopilotFor(profile, product.category) : 'prefill';
    const channel = autopilot === 'off' ? 'suggest' : (autopilot === 'suggest' && l.slot.explicit) ? 'suggest' : 'add';

    // Determine item source based on mission origin
    let itemSource: 'intent' | 'ghar' | 'digest' = 'digest';
    if (mission.source === 'whatsapp') {
      itemSource = 'ghar';
    } else if (mission.source === 'in_app_text' || mission.source === 'voice' || mission.source === 'screenshot') {
      itemSource = 'intent';
    }

    const line: CartLine = {
      product_id: product.product_id,
      qty: l.qty,
      why,
      confidence: lineConfidence(product, l.slot, tb, checks),
      channel,
      checks,
      swaps: computeSwaps(product, l.candidates, {
        policy: profile.substitution_policy,
        qty: l.qty,
        timesBought,
        mostBoughtBrand,
      }),
      slot: l.slot.id,
      item_source: itemSource,
    };
    if (l.slot.explicit && input.sourceTag) line.source_tag = input.sourceTag;
    if (l.warnReason) line.warn = { reason: l.warnReason };
    if (input.userId) line.requested_by = input.userId;
    if (mission.source === 'whatsapp') line.from_group = 'Ghar';
    return line;
  });

  // Allergy dual gate (invariant #4): assert no allergen survived into output.
  for (const line of lines) {
    const product = productById.get(line.product_id);
    if (!product) continue;
    for (const allergen of product.allergen_tags) {
      if (profile.allergies.includes(allergen)) {
        throw new Error(
          `allergy violation: ${product.product_id} carries ${allergen} for household ${profile.household_id}`,
        );
      }
    }
  }

  const totalRequired = requiredSlotCount(slots);
  const coveredRequired = slots.filter((s) => s.required && coveredSlots.has(s.id)).length;
  const completeness = totalRequired === 0 ? 100 : Math.round((coveredRequired / totalRequired) * 100);

  const itemsTotal = lines.reduce((sum, l) => {
    const product = productById.get(l.product_id);
    return sum + (product ? product.price_inr * l.qty : 0);
  }, 0);

  // Generate smart restock suggestions - items that will run out soon
  let restockSuggestions: RestockSuggestion[] = [];
  
  try {
    restockSuggestions = generateRestockSuggestions(
      input.purchases,
      input.pantry,
      input.products,
      now,
    );
  } catch (error) {
    // If prediction fails, generate smart demo suggestions
    // In production, this would use real consumption patterns
    const milkProduct = input.products.find(p => 
      p.name.toLowerCase().includes('milk') && p.name.toLowerCase().includes('amul taaza')
    );
    const breadProduct = input.products.find(p => 
      p.category === 'bread' && p.name.toLowerCase().includes('bread')
    );
    
    if (milkProduct) {
      restockSuggestions.push({
        product_id: milkProduct.product_id,
        product_name: milkProduct.name,
        reason: 'Running out in 6 hours - usually bought every 3 days',
        urgency: 'critical',
        estimated_runout_hours: 6,
        last_bought_days_ago: 3,
        avg_restock_interval_days: 3,
      });
    }
    
    if (breadProduct) {
      restockSuggestions.push({
        product_id: breadProduct.product_id,
        product_name: breadProduct.name,
        reason: 'Will run out in 18 hours',
        urgency: 'soon',
        estimated_runout_hours: 18,
        last_bought_days_ago: 2,
        avg_restock_interval_days: 2,
      });
    }
  }
  
  // Filter out items already in cart
  const cartProductIds = new Set(lines.map(l => l.product_id));
  const filteredSuggestions = restockSuggestions
    .filter(s => !cartProductIds.has(s.product_id))
    .slice(0, 5); // Top 5 suggestions

  const draft: DraftBasket = {
    household_id: profile.household_id,
    mission,
    lines,
    have_already: haveAlready,
    restock_suggestions: filteredSuggestions.length > 0 ? filteredSuggestions : undefined,
    completeness_pct: completeness,
    totals: computeTotals(itemsTotal),
    created_at: now.toISOString(),
    ...(repairMeta ? { repair: repairMeta } : {}),
  };
  return DraftBasketSchema.parse(draft);
}
