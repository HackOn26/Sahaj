import { describe, expect, it } from 'vitest';
import { z } from 'zod';

describe('scaffold', () => {
  it('zod parses at the boundary', () => {
    const schema = z.object({ confirm: z.literal(true) });
    expect(schema.safeParse({ confirm: true }).success).toBe(true);
    expect(schema.safeParse({ confirm: false }).success).toBe(false);
  });
});
