// Draft-basket mutations: remove (with skip-on-digest), swap (policy-bounded),
// and confirm (the ONLY order path, invariant #1). Confirm records purchase
// events, refreshes the pantry, and clears the draft.
import { recomputeAggregates } from '@/core/basket';
import { buildAffinityIndex } from '@/core/affinity';
import { computeSwaps, passesFilter, buildDietary } from '@/core/solver';
import {
  type CartLine,
  type DraftBasket,
  type Order,
  type PurchaseEvent,
} from '@/core/types';
import type { Repositories } from '@/core/repos';
import { HttpError } from './http';
import { recomputePantry } from './pantry-service';

async function priceLookup(repos: Repositories): Promise<(id: string) => number> {
  const products = await repos.catalog.listAll();
  const byId = new Map(products.map((p) => [p.product_id, p.price_inr]));
  return (id: string) => byId.get(id) ?? 0;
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
  const next: DraftBasket = { ...draft, lines, ...recomputeAggregates({ ...draft, lines }, priceOf) };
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
  const sameCategory = products.filter((p) => p.category === newProduct.category && passesFilter(p, filterCtx));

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
  const next: DraftBasket = { ...draft, lines, ...recomputeAggregates({ ...draft, lines }, priceOf) };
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
  await repos.drafts.clear(householdId);
  return order;
}
