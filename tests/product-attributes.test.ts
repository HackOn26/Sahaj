import { describe, expect, it } from 'vitest';
import { productInsight, coverageDays } from '@/core/product-attributes';
import type { Product } from '@/core/types';

const product = (category: string, perishable = false): Product => ({
  product_id: category, name: category, category: category as Product['category'], brand: 'B',
  price_inr: 50, need_slots: [], unit_size: '1', pack_units: 1, stock_at_store: 9, perishable,
  diet_tags: ['vegetarian'], allergen_tags: [], rating: 4, complaint_rate: 0.02,
});

describe('product attributes', () => {
  it('scores whole/fresh foods healthier than ultra-processed', () => {
    expect(productInsight(product('vegetable')).health_score).toBeGreaterThan(
      productInsight(product('chips')).health_score,
    );
    expect(productInsight(product('soft_drink')).health_score).toBeLessThan(0.2 + 1e-9);
  });

  it('maps effort: staples cook, instant is quick, snacks are ready', () => {
    expect(productInsight(product('rice')).prep_effort).toBe('cook');
    expect(productInsight(product('noodles')).prep_effort).toBe('quick');
    expect(productInsight(product('chips')).prep_effort).toBe('ready');
  });

  it('marks treats as indulgent and staples as functional', () => {
    expect(productInsight(product('chocolate')).indulgence).toBeGreaterThan(
      productInsight(product('rice')).indulgence,
    );
  });

  it('defaults non-food categories to neutral health', () => {
    expect(productInsight(product('detergent')).health_score).toBe(0.5);
  });

  it('coverage-days = pack ÷ daily rate, Infinity when not consumed', () => {
    expect(coverageDays(2, 0.25)).toBe(8); // a 2-unit pack at 0.25/day lasts 8 days
    expect(coverageDays(1, 0)).toBe(Infinity);
  });
});
