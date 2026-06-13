// "Don't forget" suggestions: items this household usually buys ALONGSIDE
// what's already in the current draft, but hasn't added this time. Bridges the
// pure association engine (src/core/associations.ts) to the repositories.
//
// Like the rest of the app this is per-household and history-driven — the
// suggestions for The Vermas differ from Priya's because their baskets differ.
import { buildAssociationModel } from '@/core/associations';
import type { Repositories } from '@/core/repos';

export interface SuggestionLine {
  product_id: string;
  name: string;
  brand: string;
  price_inr: number;
  unit_size: string;
  /** Human "why": "You usually add this with Amul Milk". */
  reason: string;
  /** P(this | trigger) over past baskets — surfaced as a subtle strength cue. */
  confidence: number;
}

/** Short, brand-led label for the trigger item used in the reason string. */
function triggerLabel(name: string): string {
  // Names are like "Amul Taaza Toned Milk 1L" — keep the first few words.
  return name.split(' ').slice(0, 3).join(' ');
}

export async function getCoPurchaseSuggestions(
  repos: Repositories,
  householdId: string,
  limit = 3,
): Promise<SuggestionLine[]> {
  const draft = await repos.drafts.get(householdId);
  if (!draft || draft.lines.length === 0) return [];

  const [purchases, profile] = await Promise.all([
    repos.purchases.listByHousehold(householdId),
    repos.households.get(householdId),
  ]);

  const model = buildAssociationModel(purchases);

  // Don't suggest anything already in the basket OR already marked as on-hand.
  const exclude = [
    ...draft.lines.map((l) => l.product_id),
    ...draft.have_already.map((h) => h.product_id),
  ];
  // Over-fetch, then drop out-of-stock / unsafe items before trimming to limit.
  const raw = model.suggest(exclude, limit * 3);
  if (raw.length === 0) return [];

  const ids = [...new Set(raw.flatMap((s) => [s.product_id, s.trigger_product_id]))];
  const products = await repos.catalog.getMany(ids);
  const byId = new Map(products.map((p) => [p.product_id, p]));
  const allergies = new Set(profile?.allergies ?? []);

  const lines: SuggestionLine[] = [];
  for (const s of raw) {
    const product = byId.get(s.product_id);
    if (!product) continue;
    if (product.stock_at_store <= 0) continue;
    // Defensive allergy gate (invariant #4): never surface an allergen SKU,
    // even though items come from the household's own purchase history.
    if (product.allergen_tags.some((t) => allergies.has(t))) continue;

    const trigger = byId.get(s.trigger_product_id);
    const reason = trigger
      ? `You usually add this with ${triggerLabel(trigger.name)}`
      : 'You usually add this';
    lines.push({
      product_id: product.product_id,
      name: product.name,
      brand: product.brand,
      price_inr: product.price_inr,
      unit_size: product.unit_size,
      reason,
      confidence: s.confidence,
    });
    if (lines.length >= limit) break;
  }
  return lines;
}
