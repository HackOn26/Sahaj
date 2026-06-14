// The feed must ACT on the behavioural signals: surface a contextual shelf only
// when its signal is live, and stay quiet otherwise. Each scenario uses a unique
// household id because signals-service caches per household for the process.
import { describe, expect, it } from 'vitest';
import { getFeed, dedupeFeed, type FeedItem, type FeedShelf } from '@/infra/feed-service';
import type { Repositories } from '@/core/repos';
import type { HouseholdProfile, InteractionEvent, Order, Product, PurchaseEvent } from '@/core/types';
import {
  MemoryCatalogRepo,
  MemoryDraftRepo,
  MemoryHouseholdRepo,
  MemoryInteractionEventRepo,
  MemoryOrderRepo,
  MemoryPantryRepo,
  MemoryPurchaseEventRepo,
  MemoryRuleRepo,
  MemorySkipEventRepo,
} from '@/infra/memory/repos';

const DAY = 86_400_000;
const iso = (now: Date, daysBack: number, hourUtc = 12) =>
  new Date(now.getTime() - daysBack * DAY - (hourUtc - 12) * 3_600_000).toISOString();

const product = (id: string, category: string, price = 50, pack = 1, rating = 4): Product => ({
  product_id: id, name: id, category: category as Product['category'], brand: 'B', price_inr: price,
  need_slots: [], unit_size: '1', pack_units: pack, stock_at_store: 9, perishable: false,
  diet_tags: ['vegetarian'], allergen_tags: [], rating, complaint_rate: 0.02,
});

const buy = (hid: string, id: string, category: string, at: string, pack = 1): PurchaseEvent => ({
  household_id: hid, product_id: id, category: category as Product['category'], pack_units: pack, purchased_at: at,
});

function profile(hid: string, members = 2): HouseholdProfile {
  return {
    household_id: hid,
    members: Array.from({ length: members }, (_, i) => ({ user_id: `${hid}-u${i}`, name: `m${i}` })),
    diet: ['vegetarian'], allergies: [], brand_locks: {}, substitution_policy: 'cheaper_ok',
    monthly_budget_hint: 8000, category_criticality: {}, autopilot: {}, society_mode: false,
  };
}

async function buildRepos(p: {
  hid: string; products: Product[]; purchases: PurchaseEvent[]; orders?: Order[]; interactions?: InteractionEvent[];
}): Promise<Repositories> {
  const repos: Repositories = {
    households: new MemoryHouseholdRepo(),
    catalog: new MemoryCatalogRepo(p.products),
    pantry: new MemoryPantryRepo(),
    rules: new MemoryRuleRepo(),
    orders: new MemoryOrderRepo(),
    drafts: new MemoryDraftRepo(),
    purchases: new MemoryPurchaseEventRepo(p.purchases),
    skips: new MemorySkipEventRepo(),
    interactions: new MemoryInteractionEventRepo(),
  };
  await repos.households.put(profile(p.hid));
  for (const o of p.orders ?? []) await repos.orders.add(o);
  for (const e of p.interactions ?? []) await repos.interactions.add(e);
  return repos;
}

const TIGHT = new Date('2026-06-28T12:00:00Z'); // end of month → pay-cycle "tight"
const MID = new Date('2026-06-15T12:00:00Z'); // mid-month → no money pressure

describe('feed acts on behavioural signals', () => {
  it('surfaces a "better value" shelf when money is tight, with the cheapest unit price', async () => {
    const products = [
      product('rice_premium', 'rice', 240, 1),
      product('rice_value', 'rice', 100, 1), // same category, far cheaper per unit
    ];
    const purchases = [
      buy('feed_value', 'rice_premium', 'rice', iso(TIGHT, 4)),
      buy('feed_value', 'rice_premium', 'rice', iso(TIGHT, 9)),
    ];
    const repos = await buildRepos({ hid: 'feed_value', products, purchases });
    const feed = await getFeed(repos, 'feed_value', TIGHT);
    const value = feed.shelves.find((s) => s.id === 'value');
    expect(value).toBeDefined();
    expect(value?.items.map((i) => i.product_id)).toContain('rice_value');
  });

  it('does NOT surface the value shelf mid-month with no trade-down', async () => {
    const products = [product('rice_premium', 'rice', 240), product('rice_value', 'rice', 100)];
    const purchases = [buy('feed_novalue', 'rice_premium', 'rice', iso(MID, 4))];
    const repos = await buildRepos({ hid: 'feed_novalue', products, purchases });
    const feed = await getFeed(repos, 'feed_novalue', MID);
    expect(feed.shelves.find((s) => s.id === 'value')).toBeUndefined();
  });

  it('surfaces a gentle "fresh" shelf only when the diet trend is declining', async () => {
    const products = [
      product('veg', 'vegetable'), product('chips', 'chips'),
      product('spinach', 'vegetable'), // unbought fresh (cook-category) pick to fill the nudge
    ];
    const purchases = [
      buy('feed_diet', 'veg', 'vegetable', iso(MID, 25)),
      buy('feed_diet', 'veg', 'vegetable', iso(MID, 22)),
      buy('feed_diet', 'veg', 'vegetable', iso(MID, 18)),
      buy('feed_diet', 'chips', 'chips', iso(MID, 5)),
      buy('feed_diet', 'chips', 'chips', iso(MID, 3)),
      buy('feed_diet', 'chips', 'chips', iso(MID, 1)),
    ];
    const repos = await buildRepos({ hid: 'feed_diet', products, purchases });
    const feed = await getFeed(repos, 'feed_diet', MID);
    const fresh = feed.shelves.find((s) => s.id === 'fresh_nudge');
    expect(fresh).toBeDefined();
    expect(fresh?.items.map((i) => i.product_id)).toContain('spinach');
    // Health-gated: every fresh-nudge item is genuinely nourishing (≥ 0.7).
    expect(fresh?.items.every((i) => i.health_score >= 0.7)).toBe(true);
  });

  it('surfaces a revertable "hosting" shelf on a one-off spike', async () => {
    const products = [product('cola_a', 'soft_drink'), product('cola_b', 'soft_drink', 60, 1, 5)];
    const line = {
      product_id: 'x', qty: 1, why: '', confidence: 1, channel: 'add' as const,
      checks: { in_stock: true, allergy_safe: true, budget_fit: true, fresh: true }, swaps: [],
    };
    const totals = { items: 0, delivery_fee: 0, handling_fee: 0, platform_fee: 0, payable: 100 };
    const order = (id: string, d: number, n: number): Order => ({
      order_id: id, household_id: 'feed_host', lines: Array(n).fill(line), totals, confirmed_at: iso(MID, d),
    });
    const orders = [order('o1', 30, 3), order('o2', 24, 3), order('o3', 18, 3), order('o4', 12, 3), order('o5', 5, 12)];
    const purchases = [buy('feed_host', 'cola_a', 'soft_drink', iso(MID, 5))]; // the spike-day category
    const repos = await buildRepos({ hid: 'feed_host', products, purchases, orders });
    const feed = await getFeed(repos, 'feed_host', MID);
    const hosting = feed.shelves.find((s) => s.id === 'hosting');
    expect(hosting).toBeDefined();
    expect(hosting?.items.map((i) => i.product_id)).toContain('cola_b');
  });

  it('suppresses a rejected item (added-then-removed) from every shelf', async () => {
    const products = [
      product('rice_a', 'rice', 120, 1, 4), // bought → makes "rice" an own category
      product('rice_b', 'rice', 120, 1, 5), // unbought, top-rated → would appear in "discover"…
    ];
    const purchases = [buy('feed_suppress', 'rice_a', 'rice', iso(MID, 4)), buy('feed_suppress', 'rice_a', 'rice', iso(MID, 9))];
    const at = (d: number) => new Date(MID.getTime() - d * DAY).toISOString();
    const interactions: InteractionEvent[] = [
      { household_id: 'feed_suppress', kind: 'add', product_id: 'rice_b', at: at(2) },
      { household_id: 'feed_suppress', kind: 'remove', product_id: 'rice_b', at: at(1) }, // …but they rejected it
    ];
    const repos = await buildRepos({ hid: 'feed_suppress', products, purchases, interactions });
    const feed = await getFeed(repos, 'feed_suppress', MID);
    const allIds = feed.shelves.flatMap((s) => s.items.map((i) => i.product_id));
    expect(allIds).not.toContain('rice_b');
  });

  it('de-dupes: no product repeats, category clutter is capped, need-slots collapse', () => {
    const item = (id: string, category: string, slots: string[] = []): FeedItem => ({
      product_id: id, name: id, brand: 'B', category, price_inr: 50, unit_size: '1',
      perishable: false, expiry_date: null, rating: 4, health_score: 0.5, prep_effort: 'ready', need_slots: slots,
    });
    const shelves: FeedShelf[] = [
      { id: 'regulars', title: '', subtitle: '', items: [item('a', 'milk')] },
      { id: 'discover', title: '', subtitle: '', items: [item('a', 'milk'), item('b', 'chips'), item('c', 'chips'), item('d', 'chips')] },
    ];
    const out = dedupeFeed(shelves, { suggestionIds: new Set(['discover']), maxPerCategory: 2, sliceCap: 10 });
    const discover = out.find((s) => s.id === 'discover');
    expect(discover?.items.map((i) => i.product_id)).not.toContain('a'); // already in regulars
    expect(discover?.items.filter((i) => i.category === 'chips')).toHaveLength(2); // capped at 2

    // Two SKUs sharing a need-slot collapse to one.
    const slotted: FeedShelf[] = [
      { id: 'discover', title: '', subtitle: '', items: [item('x', 'atta', ['atta_5kg']), item('y', 'atta', ['atta_5kg'])] },
    ];
    const collapsed = dedupeFeed(slotted, { suggestionIds: new Set(['discover']), maxPerCategory: 5, sliceCap: 10 });
    expect(collapsed[0]?.items).toHaveLength(1);
  });

  it('surfaces a "quick" shelf for a time-poor (instant-food) household', async () => {
    const products = [
      product('maggi', 'noodles'), product('soup', 'soup'), product('rice', 'rice'),
      product('pasta', 'pasta'), // unbought quick pick to fill the shelf
    ];
    // mostly quick-cook shortcuts (noodles + soup) vs one scratch item → time-poor
    const purchases = [
      buy('feed_quick', 'maggi', 'noodles', iso(MID, 12)),
      buy('feed_quick', 'soup', 'soup', iso(MID, 6)),
      buy('feed_quick', 'rice', 'rice', iso(MID, 2)),
    ];
    const repos = await buildRepos({ hid: 'feed_quick', products, purchases });
    const feed = await getFeed(repos, 'feed_quick', MID);
    expect(feed.shelves.find((s) => s.id === 'quick')).toBeDefined();
  });

  it('carries derived product attributes (health_score, prep_effort) on feed items', async () => {
    const products = [product('veg', 'vegetable')];
    const purchases = [buy('feed_attrs', 'veg', 'vegetable', iso(MID, 3))];
    const repos = await buildRepos({ hid: 'feed_attrs', products, purchases });
    const feed = await getFeed(repos, 'feed_attrs', MID);
    const item = feed.shelves.flatMap((s) => s.items).find((i) => i.product_id === 'veg');
    expect(item?.health_score).toBeGreaterThan(0.5);
    expect(item?.prep_effort).toBe('cook');
  });

  it('fires the fresh nudge on a positive intention–behaviour gap (even if trend is steady)', async () => {
    const products = [
      product('veg', 'vegetable'), product('chips', 'chips'),
      product('milk_fresh', 'milk'), // unbought fresh pick to fill the nudge
    ];
    // Steady all-junk purchases (trend NOT declining), but fresh intent in-app.
    const purchases = [
      buy('feed_gap', 'chips', 'chips', iso(MID, 18)),
      buy('feed_gap', 'chips', 'chips', iso(MID, 10)),
      buy('feed_gap', 'chips', 'chips', iso(MID, 3)),
    ];
    const at = (d: number) => new Date(MID.getTime() - d * DAY).toISOString();
    const interactions: InteractionEvent[] = [
      { household_id: 'feed_gap', kind: 'add', product_id: 'veg', at: at(6) },
      { household_id: 'feed_gap', kind: 'add', product_id: 'veg', at: at(4) },
      { household_id: 'feed_gap', kind: 'add', product_id: 'veg', at: at(2) },
    ];
    const repos = await buildRepos({ hid: 'feed_gap', products, purchases, interactions });
    const feed = await getFeed(repos, 'feed_gap', MID);
    expect(feed.shelves.find((s) => s.id === 'fresh_nudge')).toBeDefined();
  });

  it('stays quiet (no contextual shelves) for a steady, mid-month household', async () => {
    const products = [product('veg', 'vegetable'), product('atta', 'atta')];
    const purchases = [
      buy('feed_none', 'veg', 'vegetable', iso(MID, 20)),
      buy('feed_none', 'veg', 'vegetable', iso(MID, 10)),
      buy('feed_none', 'atta', 'atta', iso(MID, 2)),
    ];
    const repos = await buildRepos({ hid: 'feed_none', products, purchases });
    const feed = await getFeed(repos, 'feed_none', MID);
    const ids = feed.shelves.map((s) => s.id);
    expect(ids).not.toContain('value');
    expect(ids).not.toContain('hosting');
    expect(ids).not.toContain('fresh_nudge');
  });
});
