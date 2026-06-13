// Deterministic clock. In mock mode the whole app pins "now" to SEED_NOW so the
// digest, pantry, and golden basket are reproducible run to run. Core functions
// (state engine, solver) always take an explicit `now` argument — they never
// read the wall clock — keeping the core pure and testable (CLAUDE.md).

export const SEED_NOW_ISO = '2026-06-13T00:00:00.000Z';

export function seedNow(): Date {
  return new Date(SEED_NOW_ISO);
}
