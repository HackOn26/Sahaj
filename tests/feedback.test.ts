import { describe, expect, it } from 'vitest';
import { applyFeedback, resolveFeedback } from '@/infra/feedback-service';
import { handleIntent } from '@/infra/intent-service';
import { generateDigest } from '@/infra/digest-service';
import { MockLlmClient } from '@/infra/llm/mock';
import { isParseFailed, type FeedbackExtraction } from '@/core/types';
import { buildSeed } from '../data/build-seed';
import { freshRepos, HID, NOW } from './helpers';

const llm = new MockLlmClient();
const BREAD = 'p-bread-harvest-gold-400g';
const MILK = 'p-milk-amul-taaza-1l';

describe('feedback resolution (§7 M7 AC)', () => {
  it('resolves "bread" avoid feedback to the household\'s Harvest Gold SKU', () => {
    const seed = buildSeed();
    const extraction: FeedbackExtraction = {
      rule: 'avoid',
      target: { category: 'bread', name_hint: 'bread' },
      reason: 'You reported this bread was stale.',
      severity: 'high',
    };
    // resolveFeedback resolves against one household's purchases (as applyFeedback
    // does via listByHousehold); scope the seed's multi-household history to HID.
    const history = seed.order_history.filter((e) => e.household_id === HID);
    const rules = resolveFeedback(extraction, seed.products, history, HID, NOW);
    expect(rules.length).toBeGreaterThan(0);
    expect(rules.map((r) => r.product_id)).toContain(BREAD);
    for (const r of rules) {
      expect(r.rule).toBe('avoid');
      expect(r.reason).toContain('stale');
    }
  });

  it('applyFeedback("this bread was stale — never again") rebuilds a digest without the bread, citing why', async () => {
    const repos = await freshRepos();

    // Before: digest includes the bread.
    const before = await generateDigest(repos, HID, NOW);
    expect(before.lines.map((l) => l.product_id)).toContain(BREAD);

    const result = await applyFeedback(repos, llm, HID, 'this bread was stale — never again', NOW);
    expect(isParseFailed(result)).toBe(false);
    if (isParseFailed(result)) return;
    expect(result.some((r) => r.product_id === BREAD && r.rule === 'avoid')).toBe(true);

    // The rule carries the cited why.
    const stored = await repos.rules.listByHousehold(HID);
    expect(stored.find((r) => r.product_id === BREAD)?.reason).toContain('stale');

    // After: rebuilt digest excludes the avoided bread.
    const after = await generateDigest(repos, HID, NOW);
    expect(after.lines.map((l) => l.product_id)).not.toContain(BREAD);
  });

  it('returns ParseFailed for non-actionable feedback', async () => {
    const repos = await freshRepos();
    const result = await applyFeedback(repos, llm, HID, 'sab badhiya tha', NOW);
    expect(isParseFailed(result)).toBe(true);
  });
});

describe('Ghar WhatsApp sim (§7 M7 AC)', () => {
  it('"doodh khatam" adds a milk line tagged "from Ghar group"', async () => {
    const repos = await freshRepos();
    const result = await handleIntent(
      repos,
      llm,
      HID,
      { text: 'doodh khatam', source: 'whatsapp' },
      NOW,
    );
    expect(isParseFailed(result)).toBe(false);
    if (isParseFailed(result)) return;
    const milkLine = result.lines.find((l) => l.product_id === MILK);
    expect(milkLine).toBeDefined();
    expect(milkLine?.source_tag).toBe('from Ghar group');
  });

  it('honors the milk brand lock (Amul Taaza) for the restock', async () => {
    const repos = await freshRepos();
    const result = await handleIntent(repos, llm, HID, { text: 'doodh khatam', source: 'whatsapp' }, NOW);
    if (isParseFailed(result)) throw new Error('unexpected parse failure');
    // The only milk line is the locked brand SKU.
    const milkLines = result.lines.filter((l) => l.product_id.startsWith('p-milk-'));
    expect(milkLines.every((l) => l.product_id === MILK)).toBe(true);
  });
});
