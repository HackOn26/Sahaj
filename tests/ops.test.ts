import { describe, expect, it } from 'vitest';
import { buildForecast } from '@/core/ops/forecast';
import { forecastForPincode, TOP_SKUS } from '@/infra/ops-service';
import { OpsForecast } from '@/core/types';
import { freshRepos } from './helpers';

const SKUS = [
  { sku: 'p-milk-amul-taaza-1l', cohortRatePerDay: 0.5 },
  { sku: 'p-atta-aashirvaad-5kg', cohortRatePerDay: 0.033 },
  { sku: 'p-popcorn-act2-butter-90g', cohortRatePerDay: 0.05 },
];

describe('ops forecast (§7 M7 AC)', () => {
  it('is deterministic for a pincode', () => {
    expect(buildForecast('560034', SKUS)).toEqual(buildForecast('560034', SKUS));
  });

  it('has a 48h horizon and p10 ≤ expected ≤ p90 bands', () => {
    const fc = buildForecast('560034', SKUS);
    expect(fc.horizon_hours).toBe(48);
    for (const d of fc.sku_demand) {
      expect(d.p10).toBeLessThanOrEqual(d.expected_units);
      expect(d.expected_units).toBeLessThanOrEqual(d.p90);
    }
  });

  it('produces different demand for different pincodes', () => {
    const a = buildForecast('560034', SKUS);
    const b = buildForecast('110001', SKUS);
    expect(a).not.toEqual(b);
  });

  it('validates against the OpsForecast schema', () => {
    expect(OpsForecast.safeParse(buildForecast('560078', SKUS)).success).toBe(true);
  });

  it('forecastForPincode covers the top SKUs via the catalog', async () => {
    const repos = await freshRepos();
    const fc = await forecastForPincode(repos, '560034');
    expect(fc.sku_demand.length).toBe(TOP_SKUS.length);
    expect(OpsForecast.safeParse(fc).success).toBe(true);
  });
});
