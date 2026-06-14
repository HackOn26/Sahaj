import { describe, expect, it } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildSeededOrders } from '../data/orders';
import { JsonDb, type DbData } from '@/infra/disk/json-db';
import { DiskHouseholdRepo, DiskOrderRepo, DiskPurchaseEventRepo } from '@/infra/disk/repos';
import type { HouseholdProfile, Product, PurchaseEvent } from '@/core/types';

const products: Product[] = [
  { product_id: 'p-milk', name: 'Amul Milk', category: 'milk', brand: 'Amul', price_inr: 70, need_slots: [], unit_size: '1L', pack_units: 1, stock_at_store: 9, perishable: true, diet_tags: ['vegetarian'], allergen_tags: ['milk'], rating: 4, complaint_rate: 0.02 },
  { product_id: 'p-bread', name: 'Britannia Bread', category: 'bread', brand: 'Britannia', price_inr: 45, need_slots: [], unit_size: '400g', pack_units: 1, stock_at_store: 9, perishable: true, diet_tags: ['vegetarian'], allergen_tags: ['gluten'], rating: 4, complaint_rate: 0.02 },
];
const ev = (product_id: string, day: string, household = 'home_001'): PurchaseEvent => ({
  household_id: household, product_id, category: 'milk', pack_units: 1, purchased_at: `${day}T08:00:00.000Z`,
});

describe('buildSeededOrders', () => {
  it('groups a household purchase history into one order per shopping day', () => {
    const orders = buildSeededOrders(
      [ev('p-milk', '2026-06-01'), ev('p-bread', '2026-06-01'), ev('p-milk', '2026-06-03')],
      products,
    );
    expect(orders).toHaveLength(2); // two distinct days
    const first = orders[0];
    expect(first?.lines).toHaveLength(2); // milk + bread same day
    expect(first?.totals.items).toBe(70 + 45);
    expect(first?.totals.payable).toBe(70 + 45 + 25 + 10 + 5); // + fees
    expect(first?.order_id).toBe('order_home_001_1');
  });

  it('keeps order ids per-household and chronological', () => {
    const orders = buildSeededOrders(
      [ev('p-milk', '2026-06-01', 'home_a'), ev('p-milk', '2026-06-02', 'home_a'), ev('p-milk', '2026-06-01', 'home_b')],
      products,
    );
    const a = orders.filter((o) => o.household_id === 'home_a');
    expect(a.map((o) => o.order_id)).toEqual(['order_home_a_1', 'order_home_a_2']);
    expect(orders.some((o) => o.order_id === 'order_home_b_1')).toBe(true);
  });
});

describe('disk persistence (JsonDb round-trip)', () => {
  function freshDb(): JsonDb {
    const dir = mkdtempSync(join(tmpdir(), 'sahaj-db-'));
    const data: DbData = { households: [], pantry: [], rules: [], orders: [], drafts: [], purchases: [], skips: [], interactions: [] };
    return new JsonDb(join(dir, 'db.json'), data);
  }
  const profile = (id: string): HouseholdProfile => ({
    household_id: id, name: id, members: [{ user_id: 'u', name: 'U' }], diet: ['vegetarian'], allergies: [],
    brand_locks: {}, substitution_policy: 'cheaper_ok', monthly_budget_hint: 3000,
    category_criticality: {}, autopilot: {}, society_mode: false,
  });

  it('a new household persists to disk and reloads from the same file', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sahaj-db-'));
    const path = join(dir, 'db.json');
    const data: DbData = { households: [], pantry: [], rules: [], orders: [], drafts: [], purchases: [], skips: [], interactions: [] };
    const db = new JsonDb(path, data);
    await new DiskHouseholdRepo(db).put(profile('home_new'));
    await db.save(); // ensure the flush completed

    // A fresh JsonDb loaded from the same file sees the new household.
    const reloaded = await JsonDb.load(path);
    expect(reloaded).not.toBeNull();
    const ids = (await new DiskHouseholdRepo(reloaded as JsonDb).listAll()).map((h) => h.household_id);
    expect(ids).toContain('home_new');
  });

  it('orders + purchases accumulate per household', async () => {
    const db = freshDb();
    const orders = new DiskOrderRepo(db);
    const purchases = new DiskPurchaseEventRepo(db);
    await orders.add({ order_id: 'o1', household_id: 'home_x', lines: [], totals: { items: 0, delivery_fee: 25, handling_fee: 10, platform_fee: 5, payable: 40 }, confirmed_at: '2026-06-10T10:00:00.000Z' });
    await purchases.add(ev('p-milk', '2026-06-10', 'home_x'));
    expect(await orders.listByHousehold('home_x')).toHaveLength(1);
    expect(await purchases.listByHousehold('home_x')).toHaveLength(1);
    expect(await orders.listByHousehold('home_other')).toHaveLength(0);
  });
});
