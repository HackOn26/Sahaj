import { describe, expect, it } from 'vitest';
import { deriveAversion, type AversionInput } from '@/core/preference';
import type { InteractionEvent, SkipEvent } from '@/core/types';

const NOW = new Date('2026-06-15T12:00:00Z');
const DAY = 86_400_000;
const iso = (daysBack: number) => new Date(NOW.getTime() - daysBack * DAY).toISOString();

const add = (id: string, d: number): InteractionEvent => ({ household_id: 'h', kind: 'add', product_id: id, at: iso(d) });
const remove = (id: string, d: number): InteractionEvent => ({ household_id: 'h', kind: 'remove', product_id: id, at: iso(d) });
const dismiss = (id: string, d: number): InteractionEvent => ({ household_id: 'h', kind: 'skip', product_id: id, source: 'feed', at: iso(d) });
const skip = (id: string, d: number): SkipEvent => ({ household_id: 'h', product_id: id, created_at: iso(d) });

const CAT: Record<string, string> = { choc: 'chocolate', cola: 'soft_drink', milk: 'milk' };
function base(over: Partial<AversionInput> = {}): AversionInput {
  return { interactions: [], skips: [], now: NOW, categoryOf: (id) => CAT[id], ...over };
}

describe('aversion / regret ledger', () => {
  it('suppresses an added-then-removed product (doubt)', () => {
    const a = deriveAversion(base({ interactions: [add('choc', 2), remove('choc', 1)] }));
    expect(a.suppressed).toContain('choc');
    expect(a.by_product.choc).toBeGreaterThanOrEqual(0.5);
  });

  it('counts regret as removed-after-add over total adds', () => {
    const a = deriveAversion(base({ interactions: [add('choc', 3), remove('choc', 2), add('milk', 1)] }));
    expect(a.regret_rate).toBe(0.5); // 1 of 2 added products pulled back
  });

  it('a single passive digest skip registers aversion but does not hard-suppress', () => {
    const a = deriveAversion(base({ skips: [skip('cola', 1)] }));
    expect(a.by_product.cola).toBeGreaterThan(0);
    expect(a.suppressed).not.toContain('cola');
  });

  it('a deliberate feed dismiss suppresses in a single tap', () => {
    const a = deriveAversion(base({ interactions: [dismiss('cola', 1)] }));
    expect(a.suppressed).toContain('cola');
  });

  it('rolls product aversion up to its category', () => {
    const a = deriveAversion(base({ interactions: [add('choc', 2), remove('choc', 1)] }));
    expect(a.by_category.chocolate).toBeGreaterThan(0);
  });

  it('decays old rejections — a stale doubt no longer suppresses', () => {
    const a = deriveAversion(base({ interactions: [add('choc', 90), remove('choc', 89)] }));
    expect(a.suppressed).not.toContain('choc'); // outside the 45-day window
  });

  it('is empty for a household with no negative signals', () => {
    const a = deriveAversion(base({ interactions: [add('milk', 1)] }));
    expect(a.suppressed).toHaveLength(0);
    expect(a.regret_rate).toBe(0);
  });
});
