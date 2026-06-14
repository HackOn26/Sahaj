import { describe, expect, it } from 'vitest';
import { reorderPolicy } from '@/core/state-engine/reorder';
import { detectShift } from '@/core/state-engine/anomaly';
import { packFit } from '@/core/pack-right';
import { categoryElasticity } from '@/core/elasticity';
import { recommendFromCohort, type CohortMember } from '@/core/recommend';
import type { Product, PurchaseEvent } from '@/core/types';

const post = (mean: number, std: number) => ({ mean, std, confidence: 0.8, observations: 5 });

describe('reorder-point (safety-stock science)', () => {
  it('reorder point = lead demand + safety stock', () => {
    const r = reorderPolicy(post(0.5, 0.1), 2, { leadTimeDays: 1, serviceLevel: 0.95 });
    expect(r.lead_demand).toBeCloseTo(0.5, 6);
    expect(r.safety_stock).toBeCloseTo(1.6449 * 0.1, 4);
    expect(r.reorder_point).toBeCloseTo(0.5 + 1.6449 * 0.1, 4);
  });
  it('a higher service level demands more safety stock', () => {
    const lo = reorderPolicy(post(0.5, 0.2), 2, { serviceLevel: 0.9 });
    const hi = reorderPolicy(post(0.5, 0.2), 2, { serviceLevel: 0.99 });
    expect(hi.safety_stock).toBeGreaterThan(lo.safety_stock);
  });
  it('flags reorder_now when stock falls to the reorder point', () => {
    expect(reorderPolicy(post(0.5, 0.1), 0.1).reorder_now).toBe(true);
    expect(reorderPolicy(post(0.5, 0.1), 5).reorder_now).toBe(false);
  });
});

describe('pack-right (waste/trip optimisation)', () => {
  it('flags a too-small pack (too many reorders)', () => {
    const f = packFit({ ratePerDay: 1, currentPackUnits: 1, perishable: false, targetCadenceDays: 7 });
    expect(f.verdict).toBe('too_small');
    expect(f.ideal_pack_units).toBeCloseTo(7, 6);
  });
  it('flags a too-big perishable pack (spoilage)', () => {
    const f = packFit({ ratePerDay: 0.1, currentPackUnits: 2, perishable: true, shelfLifeDays: 5, targetCadenceDays: 7 });
    expect(f.verdict).toBe('too_big');
    expect(f.waste_risk).toBeGreaterThan(0);
  });
  it('calls a well-matched pack good', () => {
    const f = packFit({ ratePerDay: 1, currentPackUnits: 6, perishable: false, targetCadenceDays: 7 });
    expect(f.verdict).toBe('good');
  });
});

describe('substitution-elasticity learning', () => {
  const products: Product[] = [
    { product_id: 'm1', name: 'Amul Milk', category: 'milk', brand: 'Amul', price_inr: 70, need_slots: [], unit_size: '1L', pack_units: 1, stock_at_store: 9, perishable: true, diet_tags: ['vegetarian'], allergen_tags: ['milk'], rating: 4, complaint_rate: 0.02 },
    { product_id: 'm2', name: 'Nandini Milk', category: 'milk', brand: 'Nandini', price_inr: 68, need_slots: [], unit_size: '1L', pack_units: 1, stock_at_store: 9, perishable: true, diet_tags: ['vegetarian'], allergen_tags: ['milk'], rating: 4, complaint_rate: 0.02 },
    { product_id: 'a1', name: 'Cheap Atta', category: 'atta', brand: 'BrandA', price_inr: 200, need_slots: [], unit_size: '5kg', pack_units: 1, stock_at_store: 9, perishable: false, diet_tags: ['vegetarian'], allergen_tags: [], rating: 4, complaint_rate: 0.02 },
    { product_id: 'a2', name: 'Pricey Atta', category: 'atta', brand: 'BrandB', price_inr: 320, need_slots: [], unit_size: '5kg', pack_units: 1, stock_at_store: 9, perishable: false, diet_tags: ['vegetarian'], allergen_tags: [], rating: 4, complaint_rate: 0.02 },
  ];
  const ev = (id: string, cat: string): PurchaseEvent => ({ household_id: 'h', product_id: id, category: cat as Product['category'], pack_units: 1, purchased_at: '2026-06-01T00:00:00Z' });

  it('detects brand rigidity (always the same milk brand)', () => {
    const e = categoryElasticity([ev('m1', 'milk'), ev('m1', 'milk'), ev('m1', 'milk'), ev('m1', 'milk')], products);
    const milk = e.find((x) => x.category === 'milk');
    expect(milk?.verdict).toBe('brand_rigid');
    expect(milk?.dominant_brand).toBe('Amul');
  });
  it('detects price flexibility (varied brands + prices in atta)', () => {
    const e = categoryElasticity([ev('a1', 'atta'), ev('a2', 'atta'), ev('a1', 'atta'), ev('a2', 'atta')], products);
    const atta = e.find((x) => x.category === 'atta');
    expect(atta?.verdict).toBe('price_flexible');
    expect(atta?.price_spread).toBeGreaterThan(0);
  });
});

describe('households-like-yours recommender', () => {
  const m = (id: string, diet: string[], members: number, budget: number, cats: string[]): CohortMember => ({
    household_id: id, diet, members, monthly_budget_hint: budget, categories: new Set(cats),
  });
  it('recommends staples similar households keep but you do not', () => {
    const active = m('me', ['vegetarian'], 4, 6000, ['milk', 'bread']);
    const all = [
      active,
      m('a', ['vegetarian'], 4, 6000, ['milk', 'bread', 'curd', 'atta']),
      m('b', ['vegetarian'], 5, 6500, ['milk', 'curd', 'atta']),
      m('c', ['vegetarian'], 3, 5500, ['milk', 'curd']),
    ];
    const recs = recommendFromCohort(active, all, { minShare: 0.5 });
    expect(recs.map((r) => r.category)).toContain('curd'); // all 3 similar buy curd
    expect(recs.map((r) => r.category)).not.toContain('milk'); // already buys it
  });
  it('returns nothing when there are no similar households', () => {
    const active = m('me', ['vegetarian'], 1, 1500, ['milk']);
    const all = [active, m('x', ['non_vegetarian'], 8, 20000, ['eggs', 'meat'])];
    expect(recommendFromCohort(active, all)).toHaveLength(0);
  });
});

describe('consumption-anomaly (change-point)', () => {
  it('detects a usage spike (recent rate doubled)', () => {
    const s = detectShift([0.2, 0.2, 0.2, 0.2, 0.5, 0.5, 0.5]);
    expect(s?.direction).toBe('up');
    expect(s?.significant).toBe(true);
  });
  it('calls a steady series stable', () => {
    const s = detectShift([0.3, 0.3, 0.3, 0.3, 0.3, 0.3]);
    expect(s?.direction).toBe('stable');
  });
  it('returns null without enough history', () => {
    expect(detectShift([0.3, 0.3])).toBeNull();
  });
});
