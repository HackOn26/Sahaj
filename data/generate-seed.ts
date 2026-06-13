// Seed generator entrypoint (`npm run seed`). Builds the deterministic §7
// dataset and writes data/seed.json. Asserts the headline invariants so a
// broken seed fails loudly.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildSeed } from './build-seed';

const OUT_PATH = join(import.meta.dirname, 'seed.json');

const seed = buildSeed();

const productCount = seed.products.length;
const peanutSkus = seed.products.filter((p) => p.allergen_tags.includes('peanut'));
const lockedMilk = seed.products.filter(
  (p) => p.category === 'milk' && p.name.includes('Amul Taaza'),
);
const historyDays = new Set(
  seed.order_history.map((e) => e.purchased_at.slice(0, 10)),
);

if (productCount < 300) {
  throw new Error(`seed must have >= 300 products, got ${productCount}`);
}
if (peanutSkus.length < 3) {
  throw new Error(`seed must have >= 3 peanut SKUs, got ${peanutSkus.length}`);
}
if (lockedMilk.length === 0) {
  throw new Error('seed must include the brand-locked "Amul Taaza" milk');
}
if (seed.households.length === 0) {
  throw new Error('seed must include the demo household');
}

writeFileSync(OUT_PATH, JSON.stringify(seed, null, 2));
console.log(
  `Wrote seed to ${OUT_PATH}\n` +
    `  products:       ${productCount}\n` +
    `  peanut SKUs:    ${peanutSkus.length}\n` +
    `  history events: ${seed.order_history.length} across ${historyDays.size} days\n` +
    `  households:     ${seed.households.length}`,
);
