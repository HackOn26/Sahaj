// Personalised browse feed. The default Browse view should be a feed of what
// THIS household wants — not a flat dump of the catalogue. We compose existing
// signals into shelves, each with an honest reason:
//   running_low  → pantry twin (p_stockout)
//   regulars     → purchase frequency (affinity)
//   together     → co-purchase associations on the household's regulars
//   cohort       → "households like yours" recommender
//   discover     → top-rated items in the household's own categories, unbought
// PLUS contextual shelves that ACT on the behavioural signals — surfaced only
// when the signal is live, and framed to SERVE the household, never exploit it:
//   value        → trade-down stress / end-of-month → cheaper unit-price picks
//   hosting      → a one-off spike → "re-stock for the occasion" (not a new baseline)
//   fresh_nudge  → diet drifting to packaged → a gentle handful of fresh picks
// Suggested shelves are constitution-safe (allergy + diet + avoid-rules filtered)
// and SUPPRESS the household's aversion set (rejected / skipped items), so the
// feed shows what's wanted and not what isn't. Deterministic.
import type { Product } from '@/core/types';
import type { Repositories } from '@/core/repos';
import { buildAssociationModel } from '@/core/associations';
import { recommendFromCohort, type CohortMember } from '@/core/recommend';
import { buildDietary, passesFilter } from '@/core/solver';
import { productInsight, type PrepEffort } from '@/core/product-attributes';
import { getSignals } from './signals-service';
import { HttpError } from './http';

export interface FeedItem {
  product_id: string;
  name: string;
  brand: string;
  category: string;
  price_inr: number;
  unit_size: string;
  perishable: boolean;
  expiry_date: string | null;
  rating: number;
  /** Derived product specifics, mapped so the UI can show the right cue. */
  health_score: number;
  prep_effort: PrepEffort;
  /** Interchangeability key(s) — used to collapse near-identical SKUs. */
  need_slots: string[];
  /** Why this item is in the feed (per-item or shelf-level). */
  reason?: string;
}

export type FeedShelfId =
  | 'running_low'
  | 'value'
  | 'quick'
  | 'regulars'
  | 'hosting'
  | 'fresh_nudge'
  | 'together'
  | 'cohort'
  | 'discover';

export interface FeedShelf {
  id: FeedShelfId;
  title: string;
  subtitle: string;
  items: FeedItem[];
}

export interface Feed {
  shelves: FeedShelf[];
}

function toItem(p: Product, reason?: string): FeedItem {
  const insight = productInsight(p);
  return {
    product_id: p.product_id,
    name: p.name,
    brand: p.brand,
    category: p.category,
    price_inr: p.price_inr,
    unit_size: p.unit_size,
    perishable: p.perishable,
    expiry_date: p.expiry_date ?? null,
    rating: p.rating,
    health_score: insight.health_score,
    prep_effort: insight.prep_effort,
    need_slots: p.need_slots,
    reason,
  };
}

export async function getFeed(repos: Repositories, householdId: string, now: Date): Promise<Feed> {
  const [profile, products, purchases, pantry, rules, allHouseholds] = await Promise.all([
    repos.households.get(householdId),
    repos.catalog.listAll(),
    repos.purchases.listByHousehold(householdId),
    repos.pantry.listByHousehold(householdId),
    repos.rules.listByHousehold(householdId),
    repos.households.listAll(),
  ]);
  if (!profile) throw new HttpError(404, 'household not found');

  const byId = new Map(products.map((p) => [p.product_id, p]));
  const purchasedIds = new Set(purchases.map((e) => e.product_id));

  // The feed ACTS on the behavioural signals. The negative half of the relevance
  // ledger SUPPRESSES what the household rejected (added-then-removed, skipped),
  // so we never re-expose what isn't wanted; category aversion down-ranks softly.
  const signals = await getSignals(repos, householdId, now);
  const suppressed = new Set(signals.preference.suppressed);

  // Constitution-safe + not-suppressed filter for SUGGESTED items.
  const avoidIds = new Set(rules.filter((r) => r.rule === 'avoid').map((r) => r.product_id));
  const filterCtx = { profile, dietary: buildDietary(profile, []), avoidIds, now };
  const isSafe = (p: Product): boolean => passesFilter(p, filterCtx) && !suppressed.has(p.product_id);

  // Waste-aware: a waste-sensitive household shouldn't be pushed perishables in
  // the non-fresh suggestion shelves (the fresh nudge is exempt — fresh IS the point).
  const wasteSensitive = signals.psychometrics.waste_sensitivity >= 0.5;
  const suggSafe = (p: Product): boolean => isSafe(p) && (!wasteSensitive || !p.perishable);

  // ── Shelf: running low (pantry twin) ───────────────────────────────────────
  const runningLow: FeedItem[] = pantry
    .slice()
    .sort((a, b) => b.p_stockout_next_cycle - a.p_stockout_next_cycle)
    .filter((s) => s.p_stockout_next_cycle > 0.5)
    .map((s) => byId.get(s.sku))
    .filter((p): p is Product => Boolean(p))
    .slice(0, 12)
    .map((p) => toItem(p, 'running low'));

  // ── Shelf: your regulars (purchase frequency) ──────────────────────────────
  const countById = new Map<string, number>();
  for (const e of purchases) countById.set(e.product_id, (countById.get(e.product_id) ?? 0) + 1);
  const regularsRanked = [...countById.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([id]) => byId.get(id))
    .filter((p): p is Product => Boolean(p));
  const regulars: FeedItem[] = regularsRanked.slice(0, 12).map((p) => toItem(p, 'you buy this often'));
  const regularIds = regularsRanked.map((p) => p.product_id);

  // ── Shelf: often bought together (associations on the regulars) ────────────
  const model = buildAssociationModel(purchases);
  const together: FeedItem[] = model
    .suggest(regularIds.slice(0, 8), 12)
    .map((s) => byId.get(s.product_id))
    .filter((p): p is Product => p !== undefined && !purchasedIds.has(p.product_id) && suggSafe(p))
    .slice(0, 10)
    .map((p) => toItem(p, 'you usually pair this'));

  // ── Shelf: households like yours (cohort recommender) ──────────────────────
  const cohort: CohortMember[] = [];
  for (const h of allHouseholds) {
    const hp = await repos.purchases.listByHousehold(h.household_id);
    const cats = new Set<string>();
    for (const e of hp) {
      const p = byId.get(e.product_id);
      if (p) cats.add(p.category);
    }
    cohort.push({
      household_id: h.household_id,
      diet: h.diet,
      members: h.members.length,
      monthly_budget_hint: h.monthly_budget_hint,
      categories: cats,
    });
  }
  const active = cohort.find((c) => c.household_id === householdId);
  const recs = active ? recommendFromCohort(active, cohort, { minShare: 0.5, limit: 6 }) : [];
  const cohortItems: FeedItem[] = recs
    .map((rec) => topRatedInCategory(products, rec.category, purchasedIds, suggSafe))
    .filter((p): p is Product => Boolean(p))
    .map((p) => toItem(p, 'households like yours buy this'));

  // ── Shelf: worth a try (top-rated unbought) — novelty-gated: only surface
  // "try something new" in categories where the household actually EXPLORES.
  // Where they're rigid (always rebuy the same), pushing novelty is noise.
  const novelty = signals.psychometrics.novelty_by_category;
  const ownCategories = [...new Set(regularsRanked.map((p) => p.category))].slice(0, 8);
  const discoverCategories = ownCategories.filter((cat) => (novelty[cat] ?? 0.5) >= 0.15);
  const discover: FeedItem[] = discoverCategories
    .map((cat) => topRatedInCategory(products, cat, purchasedIds, suggSafe))
    .filter((p): p is Product => Boolean(p))
    .slice(0, 10)
    .map((p) => toItem(p, 'highly rated, you haven’t tried it'));

  // ── Contextual shelf: better value (money-pressure signal) ─────────────────
  // Fires on a trade-down trend OR the tight end of the pay cycle. Surfaces the
  // cheapest-per-unit safe option in the household's own categories — value, not
  // upsell. This is serving a stretched budget, not pushing more spend.
  const moneyTight = signals.trade_down !== null || signals.pay_cycle.phase === 'tight';
  const value: FeedItem[] = moneyTight
    ? ownCategories
        .map((cat) => bestValueInCategory(products, cat, isSafe))
        .filter((p): p is Product => Boolean(p))
        .slice(0, 10)
        .map((p) => toItem(p, 'better value per unit'))
    : [];

  // ── Contextual shelf: hosting kit (one-off spike) ──────────────────────────
  // A festival/hosting spike is a one-off, not a new baseline. We offer to
  // re-stock the same categories for the occasion — and say plainly we won't
  // bake it into the routine.
  const hosting: FeedItem[] = signals.event_spike
    ? signals.event_spike.categories
        .map((cat) => topRatedInCategory(products, cat, purchasedIds, isSafe))
        .filter((p): p is Product => Boolean(p))
        .slice(0, 10)
        .map((p) => toItem(p, 'for the occasion'))
    : [];

  // ── Contextual shelf: fresh nudge (diet drifting to packaged) ──────────────
  // Fires when the diet trend is DECLINING OR there's a positive intention–
  // behaviour gap (they reach for fresh in-app more than it reaches the basket).
  // Health-GATED, not category-gated: we pick by the derived health_score, so the
  // shelf never surfaces a chilli condiment just because its catalogue label is
  // loosely "fresh". Leads with the genuinely nourishing picks.
  const wantsFresher = signals.diet_quality.trend === 'declining' || signals.psychometrics.intention_behaviour_gap >= 0.15;
  const freshNudge: FeedItem[] = wantsFresher
    ? freshPicks(products, purchasedIds, isSafe).map((p) => toItem(p, 'fresh pick'))
    : [];

  // ── Contextual shelf: quick tonight (time-poverty) ─────────────────────────
  // When the household leans on ready/quick food, surface low-effort picks up top.
  const timePoor = signals.psychometrics.effort_preference >= 0.5;
  const quick: FeedItem[] = timePoor
    ? quickPicks(products, purchasedIds, suggSafe).map((p) => toItem(p, 'low effort'))
    : [];

  const valueSubtitle =
    signals.pay_cycle.phase === 'tight'
      ? 'End of month — lower unit price on the things you buy'
      : 'Lower unit price on the things you buy';
  const hostingSubtitle = signals.event_spike
    ? `Re-stock for the occasion — we won't make a one-off your new normal`
    : '';

  // Assemble in a context-aware order: when money is tight, value rides high;
  // hosting and the fresh nudge sit just under the household's regulars.
  const shelves: FeedShelf[] = [
    { id: 'running_low', title: 'Running low', subtitle: 'Your pantry twin says these are due', items: runningLow },
    { id: 'value', title: 'Better value', subtitle: valueSubtitle, items: value },
    { id: 'quick', title: 'Quick tonight', subtitle: 'Low-effort picks for a busy week', items: quick },
    { id: 'regulars', title: 'Your regulars', subtitle: 'What you reach for most', items: regulars },
    { id: 'hosting', title: 'Hosting again?', subtitle: hostingSubtitle, items: hosting },
    { id: 'fresh_nudge', title: 'A little fresher?', subtitle: 'More packaged lately — a few fresh picks you might like', items: freshNudge },
    { id: 'together', title: 'You usually add these together', subtitle: 'Learned from your baskets', items: together },
    { id: 'cohort', title: 'Households like yours buy', subtitle: 'Same diet, size and budget', items: cohortItems },
    { id: 'discover', title: 'Worth a try', subtitle: 'Top-rated in the things you buy', items: discover },
  ];

  // Redundancy de-dupe: never show the same product twice, and cap how many
  // items of one category the suggestion shelves may repeat — "show the thing,
  // not twelve near-identical ones." When the household is decision-fatigued we
  // tighten hard (fewer items, one per category) to cut the overload.
  const fatigued = signals.psychometrics.decision_fatigue >= 0.5;
  const deduped = dedupeFeed(shelves, {
    suggestionIds: SUGGESTION_SHELVES,
    maxPerCategory: fatigued ? 1 : 3,
    sliceCap: fatigued ? 4 : Number.POSITIVE_INFINITY,
  });

  return { shelves: deduped.filter((s) => s.items.length > 0) };
}

/** Shelves that suggest NEW items (vs. the household's own due/regular staples). */
const SUGGESTION_SHELVES: ReadonlySet<FeedShelfId> = new Set<FeedShelfId>([
  'value',
  'quick',
  'hosting',
  'fresh_nudge',
  'together',
  'cohort',
  'discover',
]);

export interface DedupeOptions {
  suggestionIds: ReadonlySet<FeedShelfId>;
  /** Max items of one category across all suggestion shelves. */
  maxPerCategory: number;
  /** Max items per suggestion shelf. */
  sliceCap: number;
}

/**
 * Drop repeated products across the whole feed and thin out same-category
 * clutter in the suggestion shelves. Pure: returns new shelf objects, never
 * mutates. Baseline shelves (running low, regulars) only de-dup exact products.
 */
export function dedupeFeed(shelves: FeedShelf[], opts: DedupeOptions): FeedShelf[] {
  const seen = new Set<string>();
  const seenSlots = new Set<string>();
  const catCount = new Map<string, number>();
  return shelves.map((shelf) => {
    const isSuggestion = opts.suggestionIds.has(shelf.id);
    const kept: FeedItem[] = [];
    for (const item of shelf.items) {
      if (seen.has(item.product_id)) continue;
      if (isSuggestion) {
        if (kept.length >= opts.sliceCap) break;
        const c = catCount.get(item.category) ?? 0;
        if (c >= opts.maxPerCategory) continue;
        // Substitutability collapse: never show two SKUs that fill the same need
        // slot — "show the thing, not twelve interchangeable ones."
        if (item.need_slots.some((s) => seenSlots.has(s))) continue;
        catCount.set(item.category, c + 1);
        for (const s of item.need_slots) seenSlots.add(s);
      }
      seen.add(item.product_id);
      kept.push(item);
    }
    return { ...shelf, items: kept };
  });
}

/** Top health-gated (health_score ≥ 0.7), unbought, safe picks — one per category. */
function freshPicks(products: Product[], purchasedIds: ReadonlySet<string>, isSafe: (p: Product) => boolean): Product[] {
  const ranked = products
    .filter((p) => !purchasedIds.has(p.product_id) && p.stock_at_store > 0 && isSafe(p) && productInsight(p).health_score >= 0.7)
    .sort((a, b) => productInsight(b).health_score - productInsight(a).health_score || b.rating - a.rating);
  return onePerCategory(ranked, 10);
}

/** Top ready/quick-to-prepare, unbought, safe picks — one per category. */
function quickPicks(products: Product[], purchasedIds: ReadonlySet<string>, isSafe: (p: Product) => boolean): Product[] {
  const ranked = products
    .filter((p) => {
      const pe = productInsight(p).prep_effort;
      return !purchasedIds.has(p.product_id) && p.stock_at_store > 0 && isSafe(p) && (pe === 'ready' || pe === 'quick');
    })
    .sort((a, b) => b.rating - a.rating || a.price_inr - b.price_inr);
  return onePerCategory(ranked, 10);
}

/** Keep the first item from each category, up to `limit`, preserving order. */
function onePerCategory(ranked: Product[], limit: number): Product[] {
  const seenCat = new Set<string>();
  const out: Product[] = [];
  for (const p of ranked) {
    if (seenCat.has(p.category)) continue;
    seenCat.add(p.category);
    out.push(p);
    if (out.length >= limit) break;
  }
  return out;
}

/** Cheapest-per-unit, in-stock, constitution-safe product in a category. */
function bestValueInCategory(
  products: Product[],
  category: string,
  isSafe: (p: Product) => boolean,
): Product | undefined {
  return products
    .filter((p) => p.category === category && p.stock_at_store > 0 && isSafe(p))
    .sort((a, b) => unitPrice(a) - unitPrice(b) || b.rating - a.rating)[0];
}

function unitPrice(p: Product): number {
  return p.price_inr / Math.max(0.25, p.pack_units);
}

/** Best-rated, in-stock, constitution-safe, not-yet-bought product in a category. */
function topRatedInCategory(
  products: Product[],
  category: string,
  purchasedIds: ReadonlySet<string>,
  isSafe: (p: Product) => boolean,
): Product | undefined {
  return products
    .filter((p) => p.category === category && !purchasedIds.has(p.product_id) && p.stock_at_store > 0 && isSafe(p))
    .sort((a, b) => b.rating - a.rating || a.price_inr - b.price_inr)[0];
}
