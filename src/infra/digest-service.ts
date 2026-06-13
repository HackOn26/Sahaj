// Builds the scheduled-digest DraftBasket from state-engine candidates (not via
// the solver — the digest is a list of specific low SKUs, §5.1). Each line is
// re-filtered so avoid-rules / new allergies drop items, gets a "running low"
// tag, a days-left explanation, and policy-bounded swaps.
import { clamp01, selectDigestCandidates } from '@/core/state-engine';
import { buildDietary, computeSwaps, passesFilter } from '@/core/solver';
import { buildAffinityIndex } from '@/core/affinity';
import { explainDigestLine } from '@/core/explain';
import { computeTotals } from '@/core/fees';
import {
  type CartChecks,
  type CartLine,
  type DraftBasket,
  type MissionSpec,
} from '@/core/types';
import type { Repositories } from '@/core/repos';
import { FRESHNESS_PENALTY_DAYS } from '@/core/solver';
import { recomputePantry } from './pantry-service';

function freshCheck(perishable: boolean, expiry: string | undefined, now: Date): boolean {
  if (!perishable) return true;
  if (!expiry) return true;
  const days = (new Date(expiry).getTime() - now.getTime()) / 86_400_000;
  return days >= FRESHNESS_PENALTY_DAYS;
}

export async function generateDigest(
  repos: Repositories,
  householdId: string,
  now: Date,
): Promise<DraftBasket> {
  // Refresh the pantry first so confirms/skips since boot are reflected.
  await recomputePantry(repos, householdId, now);

  const profile = await repos.households.get(householdId);
  if (!profile) throw new Error('household not found');
  const [products, pantry, rules, purchases] = await Promise.all([
    repos.catalog.listAll(),
    repos.pantry.listByHousehold(householdId),
    repos.rules.listByHousehold(householdId),
    repos.purchases.listByHousehold(householdId),
  ]);

  const avoidIds = new Set(rules.filter((r) => r.rule === 'avoid').map((r) => r.product_id));
  const dietary = buildDietary(profile, []);
  const filterCtx = { profile, dietary, avoidIds, now };

  // Affinity indices for swaps.
  const productById = new Map(products.map((p) => [p.product_id, p]));
  const { timesBought, mostBoughtBrand } = buildAffinityIndex(products, purchases);

  const candidates = selectDigestCandidates(profile, pantry, products).filter((c) =>
    passesFilter(c.product, filterCtx),
  );

  const lines: CartLine[] = candidates.map((c) => {
    const product = c.product;
    const checks: CartChecks = {
      in_stock: product.stock_at_store > 0,
      allergy_safe: product.allergen_tags.every((a) => !profile.allergies.includes(a)),
      budget_fit: true,
      fresh: freshCheck(product.perishable, product.expiry_date, now),
    };
    const sameCategory = products.filter((p) => p.category === product.category && passesFilter(p, filterCtx));
    return {
      product_id: product.product_id,
      qty: 1,
      why: explainDigestLine(c.days_left),
      confidence: clamp01(0.5 * c.pantry.p_stockout_next_cycle + 0.5 * c.pantry.rate_confidence),
      channel: c.channel,
      checks,
      swaps: computeSwaps(product, sameCategory, {
        policy: profile.substitution_policy,
        qty: 1,
        timesBought,
        mostBoughtBrand,
      }),
      source_tag: 'running low',
    };
  });

  const itemsTotal = lines.reduce((sum, l) => {
    const product = productById.get(l.product_id);
    return sum + (product ? product.price_inr * l.qty : 0);
  }, 0);

  const mission: MissionSpec = {
    occasion: 'digest',
    constraints: { dietary: profile.diet },
    explicit_items: [],
    exclusions_from_rules: [],
    source: 'digest',
  };

  const draft: DraftBasket = {
    household_id: householdId,
    mission,
    lines,
    have_already: [],
    completeness_pct: lines.length > 0 ? 100 : 0,
    totals: computeTotals(itemsTotal),
    created_at: now.toISOString(),
  };
  await repos.drafts.put(draft);
  return draft;
}
