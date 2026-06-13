import { describe, expect, it } from 'vitest';
import { buildSeed } from '../data/build-seed';
import { Product, SeedFile } from '@/core/types';

const seed = buildSeed();

describe('seed data (§7)', () => {
  it('produces at least 300 products', () => {
    expect(seed.products.length).toBeGreaterThanOrEqual(300);
  });

  it('every product validates against the Product schema', () => {
    for (const p of seed.products) {
      const result = Product.safeParse(p);
      expect(result.success, `${p.product_id}: ${result.success ? '' : JSON.stringify(result.error?.issues)}`).toBe(true);
    }
  });

  it('has unique product ids', () => {
    const ids = new Set(seed.products.map((p) => p.product_id));
    expect(ids.size).toBe(seed.products.length);
  });

  it('includes at least 3 peanut-allergen SKUs', () => {
    const peanut = seed.products.filter((p) => p.allergen_tags.includes('peanut'));
    expect(peanut.length).toBeGreaterThanOrEqual(3);
  });

  it('includes the brand-locked Amul Taaza milk and a Colgate toothpaste', () => {
    expect(
      seed.products.some((p) => p.category === 'milk' && p.brand === 'Amul Taaza'),
    ).toBe(true);
    expect(
      seed.products.some((p) => p.category === 'toothpaste' && p.brand === 'Colgate'),
    ).toBe(true);
  });

  it('includes a near-expiry perishable for the freshness test', () => {
    const nearExpiry = seed.products.filter((p) => {
      if (!p.perishable || !p.expiry_date) return false;
      const days = (new Date(p.expiry_date).getTime() - new Date(seed.seed_now).getTime()) / 86_400_000;
      return days < 3;
    });
    expect(nearExpiry.length).toBeGreaterThanOrEqual(1);
  });

  it('includes the stale-feedback demo bread (Harvest Gold)', () => {
    expect(
      seed.products.some((p) => p.product_id === 'p-bread-harvest-gold-400g'),
    ).toBe(true);
  });

  it('seeds the demo household home_001 with peanut allergy and brand locks', () => {
    expect(seed.households.length).toBe(1);
    const h = seed.households[0];
    expect(h?.household_id).toBe('home_001');
    expect(h?.allergies).toContain('peanut');
    expect(h?.diet).toContain('vegetarian');
    expect(h?.brand_locks.milk).toBe('Amul Taaza');
  });

  it('has an 8-week (~56 day) order history spanning multiple distinct days', () => {
    expect(seed.order_history.length).toBeGreaterThan(20);
    const days = [...new Set(seed.order_history.map((e) => e.purchased_at.slice(0, 10)))].sort();
    const first = days[0];
    const last = days[days.length - 1];
    expect(first && last).toBeTruthy();
    const span = (new Date(last as string).getTime() - new Date(first as string).getTime()) / 86_400_000;
    expect(span).toBeGreaterThanOrEqual(45);
  });

  it('is deterministic — two builds are deeply equal', () => {
    expect(buildSeed()).toEqual(buildSeed());
  });

  it('round-trips the whole seed through JSON + schema', () => {
    const reparsed = SeedFile.parse(JSON.parse(JSON.stringify(seed)));
    expect(reparsed).toEqual(seed);
  });
});
