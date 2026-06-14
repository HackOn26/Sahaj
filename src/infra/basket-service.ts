// Draft-basket mutations: remove (with skip-on-digest), swap (policy-bounded),
// and confirm (the ONLY order path, invariant #1). Confirm records purchase
// events, refreshes the pantry, and clears the draft.
import { recomputeAggregates } from '@/core/basket';
import { buildAffinityIndex } from '@/core/affinity';
import { computeTotals } from '@/core/fees';
import {
  FRESHNESS_PENALTY_DAYS,
  buildDietary,
  computeSwaps,
  daysUntilExpiry,
  passesFilter,
} from '@/core/solver';
import {
  type CartLine,
  type DraftBasket,
  type HouseholdProfile,
  type MissionSpec,
  type Order,
  type Product,
  type PurchaseEvent,
} from '@/core/types';
import type { Repositories } from '@/core/repos';
import { HttpError } from './http';
import { recomputePantry } from './pantry-service';
import { recordInteraction } from './signals-service';
import { solveMission } from './solver-service';

const SOURCE_TAGS: Partial<Record<string, string>> = {
  screenshot: 'from your reel',
  whatsapp: 'from Ghar group',
};

interface UserLineOpts {
  product: Product;
  qty: number;
  sourceTag: string;
  why: string;
  profile: HouseholdProfile;
  sameCategory: Product[];
  timesBought: (id: string) => number;
  mostBoughtBrand: (category: string) => string | null;
  now: Date;
  warnReason?: string;
  itemSource?: 'browse' | 'pantry' | 'manual';
}

/** Build a cart line for a user-chosen item (add / reorder), with real checks + swaps. */
function buildUserLine(o: UserLineOpts): CartLine {
  const fresh = (() => {
    if (!o.product.perishable) return true;
    const days = daysUntilExpiry(o.product, o.now);
    return days === null || days >= FRESHNESS_PENALTY_DAYS;
  })();
  return {
    product_id: o.product.product_id,
    qty: o.qty,
    why: o.why,
    confidence: o.product.rating >= 4.3 ? 0.7 : 0.6,
    channel: 'add',
    checks: { in_stock: o.product.stock_at_store > 0, allergy_safe: true, budget_fit: true, fresh },
    swaps: computeSwaps(o.product, o.sameCategory, {
      policy: o.profile.substitution_policy,
      qty: o.qty,
      timesBought: o.timesBought,
      mostBoughtBrand: o.mostBoughtBrand,
    }),
    source_tag: o.sourceTag,
    item_source: o.itemSource || 'browse', // Default to 'browse' for backward compatibility
    ...(o.warnReason ? { warn: { reason: o.warnReason } } : {}),
  };
}

export async function priceLookup(repos: Repositories): Promise<(id: string) => number> {
  const products = await repos.catalog.listAll();
  const byId = new Map(products.map((p) => [p.product_id, p.price_inr]));
  return (id: string) => byId.get(id) ?? 0;
}

/**
 * Merge a freshly solved draft (recipe, reel, intent, …) into the household's
 * ACTIVE cart instead of replacing it — the cart is global. New product lines
 * are appended (deduped by product_id; an item already in the cart is kept as
 * is, not duplicated), totals are recomputed, and the merged draft's top-level
 * mission/meta comes from the new draft so its banner + reasoning still apply.
 * When there is no active cart, the new draft simply becomes the cart.
 * 
 * EDGE CASES HANDLED:
 * - Same product from multiple sources: Keeps existing (first wins)
 * - Quantity conflicts: Preserves existing quantity
 * - Budget constraints: Recomputed after merge
 * - Empty incoming draft: Returns existing unchanged
 * - Smart editing: Preserves manually added items when re-solving intent
 */
export async function mergeIntoActiveDraft(
  repos: Repositories,
  householdId: string,
  incoming: DraftBasket,
  options?: { replaceSource?: 'intent' | 'digest' | 'ghar' },
): Promise<DraftBasket> {
  const existing = await repos.drafts.get(householdId);
  
  // Edge case 1: No existing cart - use incoming as-is
  if (!existing || existing.lines.length === 0) {
    return repos.drafts.put(incoming);
  }
  
  // Edge case 2: Empty incoming draft - return existing unchanged
  if (!incoming.lines || incoming.lines.length === 0) {
    return existing;
  }
  
  // SMART EDITING: If replaceSource specified, remove old items from that source
  // and keep items from other sources (e.g., manual browse additions)
  let baseLines = existing.lines;
  if (options?.replaceSource) {
    const sourceToReplace = options.replaceSource;
    // Keep items NOT from the source being replaced
    baseLines = existing.lines.filter(l => l.item_source !== sourceToReplace);
  }
  
  const existingIds = new Set(baseLines.map((l) => l.product_id));
  
  // Edge case 3: Duplicate prevention - only add new products
  // If same product exists, preserve the existing one (with its source and quantity)
  const freshLines = incoming.lines.filter((l) => !existingIds.has(l.product_id));
  
  // Edge case 4: All items already exist - keep existing untouched
  if (freshLines.length === 0 && !options?.replaceSource) {
    return existing;
  }
  
  // Merge: base items first (preserves their sources), then new items
  const mergedLines = [...baseLines, ...freshLines];
  const priceOf = await priceLookup(repos);
  
  // Edge case 5: Budget recalculation after merge
  const merged: DraftBasket = {
    ...incoming, // Use incoming mission/meta for banner
    lines: mergedLines,
    ...recomputeAggregates({ ...incoming, lines: mergedLines }, priceOf),
  };
  
  return repos.drafts.put(merged);
}

export async function removeLine(
  repos: Repositories,
  householdId: string,
  productId: string,
  now: Date,
): Promise<DraftBasket> {
  const draft = await repos.drafts.get(householdId);
  if (!draft) throw new HttpError(404, 'no active draft');
  if (!draft.lines.some((l) => l.product_id === productId)) {
    throw new HttpError(400, `line ${productId} not in draft`);
  }

  // A digest line removed before confirm is a "skip" — dampens its cadence.
  if (draft.mission.source === 'digest') {
    await repos.skips.add({ household_id: householdId, product_id: productId, created_at: now.toISOString() });
    await recomputePantry(repos, householdId, now);
  }

  const lines = draft.lines.filter((l) => l.product_id !== productId);
  const priceOf = await priceLookup(repos);
  // Drop the budget-repair summary — it described the original solve, not this edit.
  const next: DraftBasket = { ...draft, lines, repair: undefined, ...recomputeAggregates({ ...draft, lines }, priceOf) };
  await recordInteraction(repos, householdId, { kind: 'remove', product_id: productId }, now);
  return repos.drafts.put(next);
}

export async function swapLine(
  repos: Repositories,
  householdId: string,
  lineProductId: string,
  swapProductId: string,
  now: Date,
): Promise<DraftBasket> {
  const draft = await repos.drafts.get(householdId);
  if (!draft) throw new HttpError(404, 'no active draft');
  const line = draft.lines.find((l) => l.product_id === lineProductId);
  if (!line) throw new HttpError(400, `line ${lineProductId} not in draft`);
  if (!line.swaps.some((s) => s.product_id === swapProductId)) {
    throw new HttpError(400, 'swap target is not an offered (policy-allowed) alternative');
  }

  const profile = await repos.households.get(householdId);
  if (!profile) throw new HttpError(404, 'household not found');
  const [products, rules, purchases] = await Promise.all([
    repos.catalog.listAll(),
    repos.rules.listByHousehold(householdId),
    repos.purchases.listByHousehold(householdId),
  ]);
  const newProduct = products.find((p) => p.product_id === swapProductId);
  if (!newProduct) throw new HttpError(400, 'swap target not found');

  // Re-assert allergy safety on the swapped-in product (dual gate).
  for (const allergen of newProduct.allergen_tags) {
    if (profile.allergies.includes(allergen)) {
      throw new HttpError(400, 'swap target violates an allergy');
    }
  }

  const avoidIds = new Set(rules.filter((r) => r.rule === 'avoid').map((r) => r.product_id));
  const filterCtx = { profile, dietary: buildDietary(profile, []), avoidIds, now };
  const { timesBought, mostBoughtBrand } = buildAffinityIndex(products, purchases);
  
  // Filter same-category products, excluding miscategorized items
  const sameCategory = products.filter((p) => {
    if (p.category !== newProduct.category) return false;
    if (!passesFilter(p, filterCtx)) return false;
    
    // Exclude obvious miscategorizations from swaps
    // e.g., garlic powder miscategorized as "oil" instead of spices
    if (newProduct.category === 'oil' && p.name.toLowerCase().includes('powder')) return false;
    if (newProduct.category === 'oil' && p.name.toLowerCase().includes('garlic')) return false;
    
    return true;
  });

  const newLine: CartLine = {
    ...line,
    product_id: newProduct.product_id,
    why: `${line.why} (You swapped to ${newProduct.name}.)`,
    swaps: computeSwaps(newProduct, sameCategory, {
      policy: profile.substitution_policy,
      qty: line.qty,
      timesBought,
      mostBoughtBrand,
    }),
  };

  const lines = draft.lines.map((l) => (l.product_id === lineProductId ? newLine : l));
  const priceOf = await priceLookup(repos);
  // Drop the budget-repair summary — it described the original solve, not this edit.
  const next: DraftBasket = { ...draft, lines, repair: undefined, ...recomputeAggregates({ ...draft, lines }, priceOf) };
  return repos.drafts.put(next);
}

export async function addLine(
  repos: Repositories,
  householdId: string,
  productId: string,
  now: Date,
): Promise<DraftBasket> {
  let draft = await repos.drafts.get(householdId);
  
  // Create empty basket if none exists
  if (!draft) {
    const profile = await repos.households.get(householdId);
    if (!profile) throw new HttpError(404, 'household not found');
    
    draft = {
      household_id: householdId,
      mission: {
        occasion: 'browse',
        constraints: { dietary: profile.diet, budget_inr: profile.monthly_budget_hint },
        explicit_items: [],
        exclusions_from_rules: [],
        source: 'in_app_text',
      },
      lines: [],
      have_already: [],
      completeness_pct: 0,
      totals: {
        items: 0,
        delivery_fee: 0,
        handling_fee: 0,
        platform_fee: 0,
        payable: 0,
      },
      created_at: now.toISOString(),
    };
    await repos.drafts.put(draft);
  }
  
  // If product already exists, increment quantity instead
  const existingLineIndex = draft.lines.findIndex((l) => l.product_id === productId);
  if (existingLineIndex !== -1) {
    const lines = [...draft.lines];
    const existingLine = lines[existingLineIndex];
    if (!existingLine) throw new HttpError(500, 'basket line not found');
    lines[existingLineIndex] = { ...existingLine, qty: existingLine.qty + 1 };
    const priceOf = await priceLookup(repos);
    const next: DraftBasket = { ...draft, lines, repair: undefined, ...recomputeAggregates({ ...draft, lines }, priceOf) };
    return repos.drafts.put(next);
  }

  const profile = await repos.households.get(householdId);
  if (!profile) throw new HttpError(404, 'household not found');
  const [products, rules, purchases] = await Promise.all([
    repos.catalog.listAll(),
    repos.rules.listByHousehold(householdId),
    repos.purchases.listByHousehold(householdId),
  ]);
  const product = products.find((p) => p.product_id === productId);
  if (!product) throw new HttpError(404, 'item not found');

  // Allergy gate first, with a specific, visible message (the demo moment).
  // Allergies are a SAFETY rule — absolute even for a manual add.
  const conflict = product.allergen_tags.find((a) => profile.allergies.includes(a));
  if (conflict) {
    throw new HttpError(409, `Blocked — household ${conflict} rule`);
  }
  // Then the rest of the constitution (diet, brand lock, stock, freshness).
  const avoidIds = new Set(rules.filter((r) => r.rule === 'avoid').map((r) => r.product_id));
  const filterCtx = { profile, dietary: buildDietary(profile, []), avoidIds, now };
  const lockedBrand = profile.brand_locks[product.category];
  const offBrand = Boolean(lockedBrand && product.brand !== lockedBrand);
  if (!passesFilter(product, filterCtx)) {
    // A manual tap is an explicit user choice. Brand locks steer the engine's
    // AUTO-fill (solver/digest/recipe) — they should not veto a deliberate add.
    // So if the ONLY reason this fails is the brand lock, allow it (with a note);
    // diet, avoid-rules, stock and freshness still block.
    const passesIgnoringBrand =
      offBrand &&
      passesFilter(product, {
        ...filterCtx,
        profile: { ...profile, brand_locks: { ...profile.brand_locks, [product.category]: product.brand } },
      });
    if (!passesIgnoringBrand) {
      throw new HttpError(409, 'Blocked — not available for this household');
    }
  }

  const { timesBought, mostBoughtBrand } = buildAffinityIndex(products, purchases);
  const sameCategory = products.filter((p) => p.category === product.category && passesFilter(p, filterCtx));
  const warnRule = rules.find((r) => r.rule === 'warn' && r.product_id === productId);

  const line = buildUserLine({
    product,
    qty: 1,
    sourceTag: 'added by you',
    why: offBrand ? `You added this — off your usual ${lockedBrand} for ${product.category}.` : 'You added this.',
    profile,
    sameCategory,
    timesBought,
    mostBoughtBrand,
    now,
    warnReason: warnRule?.reason,
    itemSource: 'browse', // Explicitly mark as browse source
  });

  const lines = [...draft.lines, line];
  const priceOf = await priceLookup(repos);
  const next: DraftBasket = { ...draft, lines, repair: undefined, ...recomputeAggregates({ ...draft, lines }, priceOf) };
  // A manual add — feeds the behavioural signals (decision-style, and stress-buy
  // if it's an off-cadence treat). Category lets the signal engine read intent.
  await recordInteraction(repos, householdId, { kind: 'add', product_id: productId, category: product.category, source: 'browse' }, now);
  return repos.drafts.put(next);
}

export async function reorderFromOrder(
  repos: Repositories,
  householdId: string,
  orderId: string,
  now: Date,
): Promise<DraftBasket> {
  const order = await repos.orders.get(orderId);
  if (!order) throw new HttpError(404, 'order not found');
  const profile = await repos.households.get(householdId);
  if (!profile) throw new HttpError(404, 'household not found');

  const [products, rules, purchases] = await Promise.all([
    repos.catalog.listAll(),
    repos.rules.listByHousehold(householdId),
    repos.purchases.listByHousehold(householdId),
  ]);
  const avoidIds = new Set(rules.filter((r) => r.rule === 'avoid').map((r) => r.product_id));
  const filterCtx = { profile, dietary: buildDietary(profile, []), avoidIds, now };
  const { timesBought, mostBoughtBrand } = buildAffinityIndex(products, purchases);
  const byId = new Map(products.map((p) => [p.product_id, p]));

  // Build each line together with its resolved catalog product so totals are
  // priced from real catalog entries only. A reorder of a delisted SKU (product
  // not in the catalog) is excluded entirely — never priced at 0 — so the
  // totals stay correct.
  const priced: { line: CartLine; price_inr: number; qty: number }[] = [];
  for (const ol of order.lines) {
    const product = byId.get(ol.product_id);
    if (!product) continue; // delisted SKU — drop it, don't price it at 0
    if (!passesFilter(product, filterCtx)) continue; // skip items now blocked by the constitution
    const warnRule = rules.find((r) => r.rule === 'warn' && r.product_id === product.product_id);
    const sameCategory = products.filter((p) => p.category === product.category && passesFilter(p, filterCtx));
    priced.push({
      line: buildUserLine({
        product,
        qty: ol.qty,
        sourceTag: 'reordered',
        why: 'From a past order of yours.',
        profile,
        sameCategory,
        timesBought,
        mostBoughtBrand,
        now,
        warnReason: warnRule?.reason,
      }),
      price_inr: product.price_inr,
      qty: ol.qty,
    });
  }
  if (priced.length === 0) throw new HttpError(409, 'none of that order is available right now');

  const lines: CartLine[] = priced.map((p) => p.line);

  const mission: MissionSpec = {
    occasion: 'reorder',
    constraints: { dietary: profile.diet },
    explicit_items: [],
    exclusions_from_rules: [],
    source: 'in_app_text',
  };
  const itemsTotal = priced.reduce((sum, p) => sum + p.price_inr * p.qty, 0);
  const draft: DraftBasket = {
    household_id: householdId,
    mission,
    lines,
    have_already: [],
    completeness_pct: 100,
    totals: computeTotals(itemsTotal),
    created_at: now.toISOString(),
  };
  return repos.drafts.put(draft);
}

export async function resolveBudget(
  repos: Repositories,
  householdId: string,
  budgetInr: number,
  now: Date,
): Promise<DraftBasket> {
  const draft = await repos.drafts.get(householdId);
  if (!draft) throw new HttpError(404, 'no active basket');
  // Re-run the SAME deterministic solver with a new budget cap — no new logic.
  const mission: MissionSpec = {
    ...draft.mission,
    constraints: { ...draft.mission.constraints, budget_inr: budgetInr },
  };
  const tag = SOURCE_TAGS[mission.source];
  const next = await solveMission(repos, householdId, mission, now, tag ? { sourceTag: tag } : {});
  return repos.drafts.put(next);
}

export async function confirmDraft(
  repos: Repositories,
  householdId: string,
  now: Date,
): Promise<Order> {
  const draft = await repos.drafts.get(householdId);
  if (!draft) throw new HttpError(404, 'no active draft to confirm');
  if (draft.lines.length === 0) throw new HttpError(400, 'cannot confirm an empty basket');

  const products = await repos.catalog.listAll();
  const productById = new Map(products.map((p) => [p.product_id, p]));

  const existing = await repos.orders.listByHousehold(householdId);
  const order: Order = {
    order_id: `order_${householdId}_${existing.length + 1}`,
    household_id: householdId,
    lines: draft.lines,
    totals: draft.totals,
    confirmed_at: now.toISOString(),
  };
  await repos.orders.add(order);

  // Record purchase events so the pantry restocks the bought SKUs.
  for (const line of draft.lines) {
    const product = productById.get(line.product_id);
    if (!product) continue;
    const event: PurchaseEvent = {
      household_id: householdId,
      product_id: product.product_id,
      pack_units: product.pack_units * line.qty,
      category: product.category,
      purchased_at: now.toISOString(),
    };
    await repos.purchases.add(event);
  }

  await recomputePantry(repos, householdId, now);
  await recordInteraction(repos, householdId, { kind: 'confirm' }, now);
  await repos.drafts.clear(householdId);
  return order;
}
