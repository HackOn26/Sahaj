// Loads tunable config (cohort consumption defaults, serving sizes) from the
// data/ JSON files and exposes typed accessors. These are injected into the
// pure core functions so src/core never imports data files directly.
import cohortDefaultsJson from '../../data/cohort-defaults.json';
import servingSizesJson from '../../data/serving-sizes.json';

function numericMap(json: Record<string, unknown>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(json)) {
    if (key !== '_comment' && typeof value === 'number') out[key] = value;
  }
  return out;
}

export const COHORT_DEFAULTS: Record<string, number> = numericMap(cohortDefaultsJson);
export const SERVING_SIZES: Record<string, number> = numericMap(servingSizesJson);

const COHORT_FALLBACK = 0.1;
const SERVING_FALLBACK = 4;

export function cohortRateFor(category: string): number {
  return COHORT_DEFAULTS[category] ?? COHORT_FALLBACK;
}

export function servingSizeFor(category: string): number {
  return SERVING_SIZES[category] ?? SERVING_FALLBACK;
}
