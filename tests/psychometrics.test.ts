import { describe, expect, it } from 'vitest';
import { derivePsychometrics, type PsychoInput } from '@/core/psychometrics';
import type { InteractionEvent, Product, PurchaseEvent } from '@/core/types';

const NOW = new Date('2026-06-15T12:00:00Z');
const DAY = 86_400_000;
const iso = (d: number) => new Date(NOW.getTime() - d * DAY).toISOString();

const product = (id: string, category: string, price = 50, pack = 1, perishable = false): Product => ({
  product_id: id, name: id, category: category as Product['category'], brand: 'B', price_inr: price,
  need_slots: [], unit_size: '1', pack_units: pack, stock_at_store: 9, perishable,
  diet_tags: ['vegetarian'], allergen_tags: [], rating: 4, complaint_rate: 0.02,
});
const buyCat = (id: string, category: string, d: number): PurchaseEvent => ({ household_id: 'h', product_id: id, category: category as Product['category'], pack_units: 1, purchased_at: iso(d) });
const buy = (id: string, d: number): PurchaseEvent => buyCat(id, 'rice', d);
const add = (id: string, d: number, source?: string): InteractionEvent => ({ household_id: 'h', kind: 'add', product_id: id, source, at: iso(d) });
const remove = (id: string, d: number): InteractionEvent => ({ household_id: 'h', kind: 'remove', product_id: id, at: iso(d) });

function base(over: Partial<PsychoInput> = {}): PsychoInput {
  return { purchases: [], interactions: [], skips: [], products: [], now: NOW, members: 3, lifeStage: 'family_with_kids', ...over };
}

describe('psychometrics (second-order)', () => {
  it('flags price sensitivity when the household buys below the shelf average', () => {
    // catalog: rice from ₹80 to ₹240; the household always buys the cheapest.
    const products = [product('cheap', 'rice', 80), product('mid', 'rice', 160), product('premium', 'rice', 240)];
    const purchases = [buy('cheap', 5), buy('cheap', 12), buy('cheap', 20)];
    const s = derivePsychometrics(base({ products, purchases }));
    expect(s.price_sensitivity).toBeGreaterThan(0.3);
  });

  it('reports no price sensitivity when the household buys the premium option', () => {
    const products = [product('cheap', 'rice', 80), product('premium', 'rice', 240)];
    const purchases = [buy('premium', 5), buy('premium', 12), buy('premium', 20)];
    expect(derivePsychometrics(base({ products, purchases })).price_sensitivity).toBe(0);
  });

  it('surfaces a positive intention–behaviour gap (adds fresh, buys junk)', () => {
    const products = [product('veg', 'vegetable', 40), product('chips', 'chips', 50)];
    const interactions = [add('veg', 6), add('veg', 4), add('veg', 2)]; // wants fresh in-app
    const purchases = [
      { household_id: 'h', product_id: 'chips', category: 'chips' as Product['category'], pack_units: 1, purchased_at: iso(7) },
      { household_id: 'h', product_id: 'chips', category: 'chips' as Product['category'], pack_units: 1, purchased_at: iso(5) },
      { household_id: 'h', product_id: 'chips', category: 'chips' as Product['category'], pack_units: 1, purchased_at: iso(3) },
    ];
    const s = derivePsychometrics(base({ products, interactions, purchases }));
    expect(s.intention_behaviour_gap).toBeGreaterThanOrEqual(0.15);
  });

  it('rises with decision fatigue as removes/swaps pile up', () => {
    const interactions = [remove('a', 1), remove('b', 2), remove('c', 3)];
    expect(derivePsychometrics(base({ interactions })).decision_fatigue).toBeGreaterThan(0.5);
    expect(derivePsychometrics(base({ interactions: [add('a', 1)] })).decision_fatigue).toBe(0);
  });

  it('reads impulsivity from off-routine (browse) adds vs planned digest adds', () => {
    const impulsive = derivePsychometrics(base({ interactions: [add('a', 2, 'browse'), add('b', 3, 'browse'), add('c', 4, 'browse')] }));
    expect(impulsive.impulsivity).toBeGreaterThan(0.5);
    const planned = derivePsychometrics(base({ interactions: [add('a', 2, 'digest'), add('b', 3, 'digest'), add('c', 4, 'digest')] }));
    expect(planned.impulsivity).toBe(0);
  });

  it('reads effort_preference as the quick-cook vs from-scratch ratio', () => {
    const products = [product('maggi', 'noodles'), product('soup', 'soup'), product('rice', 'rice')];
    // mostly quick-cook (noodles, soup) with one scratch item → time-poor
    const quick = derivePsychometrics(base({ products, purchases: [buyCat('maggi', 'noodles', 2), buyCat('soup', 'soup', 4), buyCat('rice', 'rice', 6)] }));
    expect(quick.effort_preference).toBeGreaterThan(0.5);
    // all scratch cooking → not time-poor
    const cook = derivePsychometrics(base({ products, purchases: [buyCat('rice', 'rice', 2), buyCat('rice', 'rice', 4), buyCat('rice', 'rice', 6)] }));
    expect(cook.effort_preference).toBe(0);
  });

  it('reads waste_sensitivity from perishables the household pulls back', () => {
    const products = [product('milk', 'milk', 50, 1, true), product('curd', 'curd', 40, 1, true)];
    const a = derivePsychometrics(base({ products, interactions: [remove('milk', 1), remove('curd', 2)] }));
    expect(a.waste_sensitivity).toBe(1);
  });

  it('reads routine_ratio as the digest-add share', () => {
    const a = derivePsychometrics(base({ interactions: [add('a', 1, 'digest'), add('b', 2, 'digest'), add('c', 3, 'browse')] }));
    expect(a.routine_ratio).toBeCloseTo(0.67, 1);
  });

  it('reads mission_ratio from goal-directed (recipe / intent) adds', () => {
    const mission = derivePsychometrics(base({ interactions: [add('a', 1, 'recipe'), add('b', 2, 'intent'), add('c', 3, 'recipe')] }));
    expect(mission.mission_ratio).toBe(1);
    const routine = derivePsychometrics(base({ interactions: [add('a', 1, 'digest'), add('b', 2, 'digest'), add('c', 3, 'digest')] }));
    expect(routine.mission_ratio).toBe(0);
  });

  it('computes per-category novelty — rigid rebuys score low, new SKUs score high', () => {
    const products = [product('r1', 'rice'), product('r2', 'rice'), product('m1', 'milk')];
    // rice: r1 first seen OUTSIDE the window, then rebought inside (rigid → 0);
    // milk: a single first-time buy inside the window (→ 1)
    const a = derivePsychometrics(base({ products, purchases: [buy('r1', 70), buy('r1', 8), buy('r1', 2), buyCat('m1', 'milk', 3)] }));
    expect(a.novelty_by_category.rice).toBe(0);
    expect(a.novelty_by_category.milk).toBe(1);
  });

  it('credits a family-with-kids household: snacks → kids, staples → adults', () => {
    const products = [product('chips', 'chips'), product('rice', 'rice')];
    const a = derivePsychometrics(base({
      members: 4, lifeStage: 'family_with_kids',
      products, purchases: [buyCat('chips', 'chips', 2), buyCat('rice', 'rice', 4), buyCat('rice', 'rice', 6)],
    }));
    expect(a.beneficiary_mix.kids).toBeGreaterThan(0);
    expect(a.beneficiary_mix.adults).toBeGreaterThan(0);
  });

  it('reads a SOLO household as "you" — snacks are NOT credited to kids', () => {
    const products = [product('chips', 'chips'), product('noodles', 'noodles')];
    const a = derivePsychometrics(base({
      members: 1, lifeStage: 'student_bachelor',
      products, purchases: [buyCat('chips', 'chips', 2), buyCat('noodles', 'noodles', 4), buyCat('chips', 'chips', 6)],
    }));
    expect(a.beneficiary_mix.kids).toBeUndefined();
    expect(a.beneficiary_mix.you).toBe(1);
  });

  it('credits an elderly household: ORS/tea → elders', () => {
    const products = [product('ors', 'ors'), product('rice', 'rice')];
    const a = derivePsychometrics(base({
      members: 2, lifeStage: 'elderly',
      products, purchases: [buyCat('ors', 'ors', 2), buyCat('rice', 'rice', 4), buyCat('rice', 'rice', 6)],
    }));
    expect(a.beneficiary_mix.elders).toBeGreaterThan(0);
    expect(a.beneficiary_mix.adults).toBeGreaterThan(0);
  });
});
