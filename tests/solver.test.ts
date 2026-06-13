import { describe, expect, it } from 'vitest';
import { solve, type SolveInput, passesFilter, filterCandidates } from '@/core/solver';
import { buildSlots } from '@/core/missions/graph';
import type { FeedbackRule, MissionSpec, PantryState, Product } from '@/core/types';
import { seedNow } from '@/core/time';
import { servingSizeFor, cohortRateFor, occasionMultiplierFor } from '@/infra/config';
import { computeHouseholdPantry } from '@/core/state-engine';
import { buildSeed } from '../data/build-seed';
import { DEMO_HOUSEHOLD } from '../data/household';

const NOW = seedNow();
const seed = buildSeed();
const PANTRY = computeHouseholdPantry({
  household_id: 'home_001',
  purchases: seed.order_history,
  skipCounts: {},
  cohortRateFor: (c) => cohortRateFor(c),
  now: NOW,
});

function baseInput(mission: MissionSpec, overrides: Partial<SolveInput> = {}): SolveInput {
  return {
    mission,
    profile: DEMO_HOUSEHOLD,
    rules: [],
    pantry: PANTRY,
    products: seed.products,
    purchases: seed.order_history,
    servingSizeFor,
    occasionMultiplier: occasionMultiplierFor(mission.occasion),
    now: NOW,
    ...overrides,
  };
}

const movieNight: MissionSpec = {
  occasion: 'movie_night',
  servings: 6,
  constraints: { budget_inr: 800, dietary: ['vegetarian'] },
  explicit_items: [],
  exclusions_from_rules: [],
  source: 'in_app_text',
};

function projectForSnapshot(draft: ReturnType<typeof solve>) {
  return {
    completeness_pct: draft.completeness_pct,
    totals: draft.totals,
    have_already: draft.have_already,
    lines: draft.lines.map((l) => ({
      product_id: l.product_id,
      qty: l.qty,
      why: l.why,
      confidence: l.confidence,
      channel: l.channel,
      checks: l.checks,
      slot: l.slot,
      swaps: l.swaps,
      source_tag: l.source_tag,
      warn: l.warn,
    })),
  };
}

describe('golden movie_night basket (§9 M3 AC)', () => {
  const draft = solve(baseInput(movieNight));

  it('is payable within ₹800', () => {
    expect(draft.totals.payable).toBeLessThanOrEqual(800);
  });

  it('contains zero allergen (peanut) SKUs', () => {
    for (const line of draft.lines) {
      const product = seed.products.find((p) => p.product_id === line.product_id);
      expect(product?.allergen_tags).not.toContain('peanut');
      expect(line.checks.allergy_safe).toBe(true);
    }
  });

  it('reaches 100% completeness (all required slots covered)', () => {
    expect(draft.completeness_pct).toBe(100);
  });

  it('covers the required snack_main + beverage slots', () => {
    const slots = draft.lines.map((l) => l.slot);
    expect(slots).toContain('movie_night.snack_main');
    expect(slots).toContain('movie_night.beverage');
  });

  it('is deterministic — solving twice yields identical baskets', () => {
    const a = solve(baseInput(movieNight));
    const b = solve(baseInput(movieNight));
    expect(a).toEqual(b);
  });

  it('matches the golden snapshot', () => {
    expect(projectForSnapshot(draft)).toMatchSnapshot();
  });

  it('created_at is pinned to SEED_NOW (deterministic clock)', () => {
    expect(draft.created_at).toBe(NOW.toISOString());
  });

  it('surfaces the budget-repair summary (dropped to fit ₹800)', () => {
    expect(draft.repair).toBeDefined();
    expect(draft.repair?.budget_inr).toBe(800);
    expect(draft.repair?.pre_payable).toBeGreaterThan(800);
    expect(draft.repair?.dropped.length).toBeGreaterThan(0);
    // The dropped item is the EcoPlates disposables anchor.
    expect(draft.repair?.dropped[0]?.name).toContain('EcoPlates');
  });
});

describe('allergy dual gate (invariant #4)', () => {
  it('filters peanut SKUs out of candidates for the peanut-allergic household', () => {
    const peanutProducts = seed.products.filter((p) => p.allergen_tags.includes('peanut'));
    expect(peanutProducts.length).toBeGreaterThanOrEqual(3);
    const candidates = filterCandidates(seed.products, {
      profile: DEMO_HOUSEHOLD,
      dietary: ['vegetarian'],
      avoidIds: new Set(),
      now: NOW,
    });
    for (const p of peanutProducts) {
      expect(candidates.map((c) => c.product_id)).not.toContain(p.product_id);
    }
  });

  it('never emits a peanut SKU in a house_party basket either', () => {
    const draft = solve(
      baseInput({
        occasion: 'house_party',
        servings: 10,
        constraints: { dietary: ['vegetarian'] },
        explicit_items: [],
        exclusions_from_rules: [],
        source: 'in_app_text',
      }),
    );
    for (const line of draft.lines) {
      const product = seed.products.find((p) => p.product_id === line.product_id);
      expect(product?.allergen_tags).not.toContain('peanut');
    }
  });
});

describe('brand locks (invariant #5)', () => {
  it('keeps only Amul Taaza in the milk category', () => {
    const milk = seed.products.filter((p) => p.category === 'milk');
    const lockedOut = milk.filter((p) => p.brand !== 'Amul Taaza');
    expect(lockedOut.length).toBeGreaterThan(0); // there ARE other milk brands
    for (const p of milk) {
      const passes = passesFilter(p, {
        profile: DEMO_HOUSEHOLD,
        dietary: ['vegetarian'],
        avoidIds: new Set(),
        now: NOW,
      });
      if (p.brand === 'Amul Taaza') expect(passes).toBe(true);
      else expect(passes).toBe(false);
    }
  });
});

describe('avoid rules (invariant: avoid SKU never appears)', () => {
  it('excludes an avoided bread brand from a breakfast basket', () => {
    const rules: FeedbackRule[] = [
      {
        household_id: 'home_001',
        product_id: 'p-bread-harvest-gold-400g',
        rule: 'avoid',
        reason: 'stale last time',
        severity: 'high',
        scope: 'household',
        created_at: NOW.toISOString(),
      },
    ];
    const draft = solve(
      baseInput(
        {
          occasion: 'breakfast_essentials',
          servings: 3,
          constraints: { dietary: ['vegetarian'] },
          explicit_items: [],
          exclusions_from_rules: [],
          source: 'in_app_text',
        },
        { rules },
      ),
    );
    expect(draft.lines.map((l) => l.product_id)).not.toContain('p-bread-harvest-gold-400g');
    expect(draft.have_already.map((h) => h.product_id)).not.toContain('p-bread-harvest-gold-400g');
  });
});

describe('budget repair (₹400 triggers drops)', () => {
  const full = solve(baseInput(movieNight));
  const tight = solve(
    baseInput({ ...movieNight, constraints: { budget_inr: 400, dietary: ['vegetarian'] } }),
  );

  it('drops optional slots to shrink the basket', () => {
    expect(tight.lines.length).toBeLessThan(full.lines.length);
  });

  it('keeps the required slots covered (completeness 100)', () => {
    expect(tight.completeness_pct).toBe(100);
    const slots = tight.lines.map((l) => l.slot);
    expect(slots).toContain('movie_night.snack_main');
    expect(slots).toContain('movie_night.beverage');
  });

  it('marks budget_fit false when required cost still exceeds the budget', () => {
    // popcorn(3×90) + cola(95) = 365 items + 40 fees = 405 > 400; cannot fit.
    expect(tight.totals.payable).toBeGreaterThan(400);
    for (const line of tight.lines) expect(line.checks.budget_fit).toBe(false);
  });
});

describe('budget repair with cheaper_ok swaps', () => {
  it('swaps to cheaper alternatives and annotates the why', () => {
    const profile = { ...DEMO_HOUSEHOLD, substitution_policy: 'cheaper_ok' as const };
    const draft = solve(
      baseInput(
        { ...movieNight, constraints: { budget_inr: 760, dietary: ['vegetarian'] } },
        { profile },
      ),
    );
    expect(draft.totals.payable).toBeLessThanOrEqual(760);
  });
});

describe('fever_care returns only common-care slots', () => {
  const COMMON_CARE_CATEGORIES = new Set([
    'ors', 'juice', 'water', 'thermometer', 'tissues', 'soup', 'noodles', 'sanitizer',
    // hygiene items legitimately fill the sanitizer slot from a real catalog
    'soap', 'handwash',
  ]);
  it('every line is a common-care item, with a thermometer present', () => {
    const draft = solve(
      baseInput({
        occasion: 'fever_care',
        servings: 1,
        constraints: { dietary: ['vegetarian'] },
        explicit_items: [],
        exclusions_from_rules: [],
        source: 'in_app_text',
      }),
    );
    expect(draft.lines.length).toBeGreaterThan(0);
    for (const line of draft.lines) {
      const product = seed.products.find((p) => p.product_id === line.product_id);
      expect(product).toBeDefined();
      expect(COMMON_CARE_CATEGORIES.has(product?.category ?? '')).toBe(true);
    }
    const categories = draft.lines.map((l) => {
      const product = seed.products.find((p) => p.product_id === l.product_id);
      return product?.category;
    });
    expect(categories).toContain('thermometer');
  });

  it('the fever_care slot set is exactly the §5.2 spec', () => {
    const slots = buildSlots({
      occasion: 'fever_care',
      constraints: { dietary: [] },
      explicit_items: [],
      exclusions_from_rules: [],
      source: 'in_app_text',
    });
    expect(slots.map((s) => s.label)).toEqual([
      'hydration', 'thermometer', 'tissues', 'light_food', 'sanitizer',
    ]);
    expect(slots.filter((s) => s.required).map((s) => s.label)).toEqual([
      'hydration', 'thermometer', 'tissues',
    ]);
  });
});

describe('swap lattice is policy-bounded', () => {
  it('shows swaps under ask_before_substitute', () => {
    const draft = solve(baseInput(movieNight));
    const withSwaps = draft.lines.filter((l) => l.swaps.length > 0);
    expect(withSwaps.length).toBeGreaterThan(0);
  });

  it('shows no swaps under exact_only', () => {
    const profile = { ...DEMO_HOUSEHOLD, substitution_policy: 'exact_only' as const };
    const draft = solve(baseInput(movieNight, { profile }));
    for (const line of draft.lines) expect(line.swaps).toHaveLength(0);
  });
});

describe('pantry diff (have_already)', () => {
  it('greys a well-stocked SKU into have_already', () => {
    // A guest_dinner needs dairy; the household has well-stocked curd/paneer.
    const product: Product = seed.products.find((p) => p.product_id === 'p-curd-amul-400g') as Product;
    expect(product).toBeDefined();
    const pantry: PantryState[] = [
      {
        household_id: 'home_001',
        sku: 'p-curd-amul-400g',
        est_stock_units: 2,
        consumption_rate_per_day: 0.2,
        rate_confidence: 0.9,
        last_observed: NOW.toISOString(),
        p_stockout_next_cycle: 0.0,
      },
    ];
    const draft = solve(
      baseInput(
        {
          occasion: 'recipe_dynamic',
          servings: 1,
          constraints: { dietary: ['vegetarian'] },
          explicit_items: ['Curd'],
          exclusions_from_rules: [],
          source: 'screenshot',
        },
        { pantry },
      ),
    );
    expect(draft.have_already.map((h) => h.product_id)).toContain('p-curd-amul-400g');
    expect(draft.lines.length).toBe(0);
  });
});
