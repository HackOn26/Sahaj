import { describe, expect, it } from 'vitest';
import {
  consumptionPosterior,
  daysToStockout,
  predictTrip,
  type TripItem,
} from '@/core/state-engine';

describe('Bayesian consumption posterior (#4)', () => {
  it('leans on the cohort prior when there are no observations', () => {
    const post = consumptionPosterior([], 0.5);
    expect(post.mean).toBeCloseTo(0.5, 6);
    expect(post.observations).toBe(0);
  });

  it('is LESS confident with no data than with consistent data', () => {
    const cold = consumptionPosterior([], 0.5);
    const warm = consumptionPosterior([0.5, 0.5, 0.5, 0.5, 0.5], 0.5);
    expect(warm.confidence).toBeGreaterThan(cold.confidence);
    expect(warm.std).toBeLessThan(cold.std);
  });

  it('pulls the mean toward observed data as evidence accumulates', () => {
    // Cohort says 0.2/day, but the household consistently consumes ~0.6/day.
    const post = consumptionPosterior([0.6, 0.6, 0.6, 0.6, 0.6, 0.6], 0.2);
    expect(post.mean).toBeGreaterThan(0.2);
    expect(post.mean).toBeLessThanOrEqual(0.6);
    // With 6 consistent obs the posterior should be well past the prior.
    expect(post.mean).toBeGreaterThan(0.45);
  });

  it('is deterministic', () => {
    expect(consumptionPosterior([0.3, 0.4], 0.25)).toEqual(consumptionPosterior([0.3, 0.4], 0.25));
  });
});

describe('days-to-stockout credible window', () => {
  it('orders low ≤ mid ≤ high (faster rate runs out sooner)', () => {
    const post = consumptionPosterior([0.5, 0.5, 0.5], 0.5);
    const w = daysToStockout(2, post);
    expect(w.days_low).toBeLessThanOrEqual(w.days_mid);
    expect(w.days_mid).toBeLessThanOrEqual(w.days_high);
  });

  it('reports 0 days when stock is already gone', () => {
    const post = consumptionPosterior([0.5], 0.5);
    const w = daysToStockout(0, post);
    expect(w.days_mid).toBe(0);
  });
});

describe('trip prediction (#1)', () => {
  const items: TripItem[] = [
    { product_id: 'milk', days_low: 0.5, days_mid: 1, days_high: 2, confidence: 0.9 },
    { product_id: 'bread', days_low: 1, days_mid: 2, days_high: 3, confidence: 0.8 },
    { product_id: 'eggs', days_low: 2, days_mid: 3, days_high: 5, confidence: 0.7 },
    { product_id: 'rice', days_low: 20, days_mid: 25, days_high: 30, confidence: 0.6 }, // far off
  ];

  it('predicts the trip date as when enough items are due (minItems-th soonest)', () => {
    const trip = predictTrip(items, { horizonDays: 10, minItems: 3 });
    expect(trip.days_until).toBe(3); // 3rd soonest (eggs) within horizon
    expect(trip.item_count).toBe(3); // rice is beyond the 10-day horizon
    expect(trip.items[0]?.product_id).toBe('milk'); // soonest first
  });

  it('returns null when nothing is due within the horizon', () => {
    const trip = predictTrip([items[3] as TripItem], { horizonDays: 10, minItems: 3 });
    expect(trip.days_until).toBeNull();
    expect(trip.item_count).toBe(0);
  });

  it('breaks ties deterministically by product_id', () => {
    const tied: TripItem[] = [
      { product_id: 'b', days_low: 1, days_mid: 2, days_high: 3, confidence: 0.5 },
      { product_id: 'a', days_low: 1, days_mid: 2, days_high: 3, confidence: 0.5 },
    ];
    expect(predictTrip(tied, { minItems: 1 }).items[0]?.product_id).toBe('a');
  });
});
