import { describe, expect, it } from 'vitest';
import { searchProducts, levenshtein, normalize, type Searchable } from '@/core/search';

const CATALOG: Searchable[] = [
  { product_id: 'p1', name: 'Amul Taaza Toned Milk 1L', brand: 'Amul Taaza', category: 'milk', popularity: 9 },
  { product_id: 'p2', name: 'Mother Dairy Toned Milk 1L', brand: 'Mother Dairy', category: 'milk', popularity: 7 },
  { product_id: 'p3', name: 'Amul Malai Paneer 200g', brand: 'Amul', category: 'paneer', popularity: 8 },
  { product_id: 'p4', name: 'Britannia Whole Wheat Bread 400g', brand: 'Britannia', category: 'bread', popularity: 6 },
  { product_id: 'p5', name: 'Aashirvaad Whole Wheat Atta 5kg', brand: 'Aashirvaad', category: 'atta', popularity: 10 },
  { product_id: 'p6', name: 'Tata Tea Gold 250g', brand: 'Tata Tea', category: 'tea', popularity: 5 },
];

describe('product search — exact & substring', () => {
  it('finds an exact brand match', () => {
    const r = searchProducts('amul', CATALOG);
    expect(r.fallback).toBe(false);
    expect(r.hits.map((h) => h.item.product_id)).toContain('p1');
    expect(r.hits.map((h) => h.item.product_id)).toContain('p3');
  });

  it('matches a multi-word query as a phrase', () => {
    const r = searchProducts('toned milk', CATALOG);
    expect(r.fallback).toBe(false);
    const ids = r.hits.map((h) => h.item.product_id);
    expect(ids).toContain('p1');
    expect(ids).toContain('p2');
    expect(ids).not.toContain('p4'); // bread is irrelevant
  });
});

describe('product search — typo tolerance', () => {
  it('"amlu" (transposed) still finds Amul', () => {
    const r = searchProducts('amlu', CATALOG);
    expect(r.fallback).toBe(false);
    expect(r.hits.map((h) => h.item.product_id)).toContain('p1');
  });

  it('"panir" (misspelled) finds paneer', () => {
    const r = searchProducts('panir', CATALOG);
    expect(r.fallback).toBe(false);
    expect(r.hits[0]?.item.product_id).toBe('p3');
  });

  it('"breaad" (doubled letter) finds bread', () => {
    const r = searchProducts('breaad', CATALOG);
    expect(r.fallback).toBe(false);
    expect(r.hits.map((h) => h.item.product_id)).toContain('p4');
  });

  it('offers a "did you mean" for a near-miss', () => {
    const r = searchProducts('ataa', CATALOG);
    expect(r.didYouMean).toBe('atta');
  });
});

describe('product search — the "never say no results" fallback', () => {
  it('gibberish "ciswrfjln" returns popular products, not empty', () => {
    const r = searchProducts('ciswrfjln', CATALOG);
    expect(r.fallback).toBe(true);
    expect(r.hits.length).toBeGreaterThan(0);
    // most popular first (Aashirvaad, popularity 10)
    expect(r.hits[0]?.item.product_id).toBe('p5');
    expect(r.hits.every((h) => h.matched === 'popular')).toBe(true);
  });

  it('a toddler mashing keys "asdfghjk" also falls back, never dead-ends', () => {
    const r = searchProducts('asdfghjk', CATALOG);
    expect(r.fallback).toBe(true);
    expect(r.hits.length).toBeGreaterThan(0);
  });

  it('empty query shows popular without marking it a failed search', () => {
    const r = searchProducts('   ', CATALOG);
    expect(r.fallback).toBe(false);
    expect(r.hits.length).toBeGreaterThan(0);
  });
});

describe('search internals', () => {
  it('normalizes punctuation and case', () => {
    expect(normalize('  Amul-Taaza!! ')).toBe('amul taaza');
  });
  it('levenshtein is bounded and correct', () => {
    expect(levenshtein('milk', 'milk')).toBe(0);
    expect(levenshtein('amlu', 'amul')).toBe(2);
    expect(levenshtein('panir', 'paneer')).toBe(2);
  });
  it('is deterministic', () => {
    expect(searchProducts('milk', CATALOG)).toEqual(searchProducts('milk', CATALOG));
  });
});
