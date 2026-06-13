import { describe, expect, it } from 'vitest';
import { MockLlmClient } from '@/infra/llm/mock';
import { MissionSpec, FeedbackExtraction, isParseFailed } from '@/core/types';
import biryani from '../data/fixtures/biryani-ingredients.json';

const llm = new MockLlmClient();

describe('MockLlmClient.parseMission', () => {
  it('parses "Movie night for 6 under ₹800" with budget', async () => {
    const r = await llm.parseMission('Movie night for 6 under ₹800');
    expect(isParseFailed(r)).toBe(false);
    const m = r as MissionSpec;
    expect(m.occasion).toBe('movie_night');
    expect(m.servings).toBe(6);
    expect(m.constraints.budget_inr).toBe(800);
    expect(MissionSpec.safeParse(m).success).toBe(true);
  });

  it('parses the ₹-less variant "Movie night for 6"', async () => {
    const r = await llm.parseMission('Movie night for 6');
    const m = r as MissionSpec;
    expect(m.occasion).toBe('movie_night');
    expect(m.servings).toBe(6);
    expect(m.constraints.budget_inr).toBeUndefined();
  });

  it('parses Hinglish "doodh khatam" → restock milk', async () => {
    const r = await llm.parseMission('doodh khatam');
    const m = r as MissionSpec;
    expect(m.occasion).toBe('restock');
    expect(m.explicit_items).toEqual(['milk']);
  });

  it('parses Hinglish "doodh khatam ho gaya" → restock milk', async () => {
    const r = await llm.parseMission('doodh khatam ho gaya');
    const m = r as MissionSpec;
    expect(m.explicit_items).toEqual(['milk']);
  });

  it('parses "Breakfast for the week" → breakfast_essentials, servings 7', async () => {
    const r = await llm.parseMission('Breakfast for the week');
    const m = r as MissionSpec;
    expect(m.occasion).toBe('breakfast_essentials');
    expect(m.servings).toBe(7);
  });

  it('returns ParseFailed for vague input', async () => {
    const r = await llm.parseMission('bas thoda');
    expect(isParseFailed(r)).toBe(true);
    if (isParseFailed(r)) expect(r.clarify.length).toBeGreaterThan(0);
  });
});

describe('MockLlmClient.extractIngredients', () => {
  it('returns exactly the 11 biryani ingredients for an image', async () => {
    const r = await llm.extractIngredients('data:image/png;base64,AAAA');
    expect(Array.isArray(r)).toBe(true);
    if (Array.isArray(r)) {
      expect(r).toHaveLength(11);
      expect(r).toEqual(biryani.ingredients);
    }
  });

  it('returns ParseFailed for an empty image', async () => {
    const r = await llm.extractIngredients('');
    expect(isParseFailed(r)).toBe(true);
  });
});

describe('MockLlmClient.parseFeedback', () => {
  it('maps "this bread was stale — never again" to an avoid rule for bread', async () => {
    const r = await llm.parseFeedback('this bread was stale — never again');
    expect(isParseFailed(r)).toBe(false);
    const f = r as FeedbackExtraction;
    expect(f.rule).toBe('avoid');
    expect(f.target.category).toBe('bread');
    expect(f.severity).toBe('high');
    expect(FeedbackExtraction.safeParse(f).success).toBe(true);
  });

  it('returns ParseFailed for non-actionable feedback', async () => {
    const r = await llm.parseFeedback('sab badhiya tha');
    expect(isParseFailed(r)).toBe(true);
  });

  it('never names a SKU (no product_id field)', async () => {
    const r = await llm.parseFeedback('this bread was stale');
    const f = r as FeedbackExtraction;
    expect('product_id' in f).toBe(false);
  });
});
