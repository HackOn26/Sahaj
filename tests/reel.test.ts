import { describe, expect, it } from 'vitest';
import { solve } from '@/core/solver';
import { computeHouseholdPantry } from '@/core/state-engine';
import type { MissionSpec } from '@/core/types';
import { seedNow } from '@/core/time';
import { servingSizeFor, cohortRateFor, occasionMultiplierFor } from '@/infra/config';
import { buildSeed } from '../data/build-seed';
import { DEMO_HOUSEHOLD } from '../data/household';
import biryani from '../data/fixtures/biryani-ingredients.json';

const NOW = seedNow();
const seed = buildSeed();
const PANTRY = computeHouseholdPantry({
  household_id: 'home_001',
  purchases: seed.order_history,
  skipCounts: {},
  cohortRateFor: (c) => cohortRateFor(c),
  now: NOW,
});

const reelMission: MissionSpec = {
  occasion: 'recipe_dynamic',
  constraints: { dietary: ['vegetarian'] },
  explicit_items: biryani.ingredients,
  exclusions_from_rules: [],
  source: 'screenshot',
};

describe('biryani reel (§9 M6 AC)', () => {
  const draft = solve({
    mission: reelMission,
    profile: DEMO_HOUSEHOLD,
    rules: [],
    pantry: PANTRY,
    products: seed.products,
    purchases: seed.order_history,
    servingSizeFor,
    occasionMultiplier: occasionMultiplierFor(reelMission.occasion),
    now: NOW,
    sourceTag: 'from your reel',
  });

  it('extracts 11 ingredients', () => {
    expect(reelMission.explicit_items).toHaveLength(11);
  });

  it('greys 6 already-stocked ingredients into have_already', () => {
    expect(draft.have_already).toHaveLength(6);
    const have = draft.have_already.map((h) => h.product_id);
    expect(have).toContain('p-rice-india-gate-basmati-5kg');
    expect(have).toContain('p-oil-amul-ghee-1l');
    expect(have).toContain('p-curd-amul-400g');
    expect(have).toContain('p-paneer-amul-200g');
    expect(have).toContain('p-vegetable-onion-1kg');
    expect(have).toContain('p-vegetable-potato-1kg');
  });

  it('leaves a 5-line cart for the missing ingredients', () => {
    expect(draft.lines).toHaveLength(5);
    // The 5 missing biryani ingredients are vegetables (tomato, mint, coriander)
    // and pastes/masala (spread). With a real 2000+ product catalog the exact SKU
    // may be any category-correct product, so assert the CATEGORY is right
    // (the category-aware matcher must not grab e.g. a "tomato-flavour noodle").
    const cats = draft.lines.map(
      (l) => seed.products.find((p) => p.product_id === l.product_id)?.category,
    );
    for (const c of cats) expect(['vegetable', 'spread']).toContain(c);
  });

  it('tags cart lines with the reel source and reaches 100% completeness', () => {
    for (const line of draft.lines) expect(line.source_tag).toBe('from your reel');
    expect(draft.completeness_pct).toBe(100);
  });
});
