// Extra seeded households (personas) beyond the demo home_001. The SAME engine
// personalises differently for each — different diet, budget, cadence, brand
// behaviour, and co-purchase patterns — which is how we showcase the
// intelligence to judges. Each persona's history is tuned so that at SEED_NOW a
// RICH set of staples is due (Generate Cart is a full basket, never a lone milk
// line), while companion items co-occur for the "don't forget" signal, a couple
// of categories carry brand variety for the price-elasticity learner, and one
// SKU per persona carries a recent cadence shift for the anomaly detector.
import type { HouseholdProfile } from '../src/core/types';
import type { CadenceSpec } from './history';

export interface Persona {
  profile: HouseholdProfile;
  specs: CadenceSpec[];
}

// ── Priya — single working professional, eggetarian, tight budget ───────────
// Breakfast-driven. Milk+banana and bread+butter+jam co-occur. Coffee brand-locked.
const PRIYA: Persona = {
  profile: {
    household_id: 'home_priya',
    name: 'Priya',
    members: [{ user_id: 'priya', name: 'Priya', diet: ['eggetarian'] }],
    diet: ['eggetarian'],
    allergies: [],
    brand_locks: { coffee: 'Nescafé' },
    substitution_policy: 'cheaper_ok',
    monthly_budget_hint: 3000,
    category_criticality: {
      coffee: 'high',
      bread: 'high',
      milk: 'medium',
      noodles: 'medium',
      butter: 'low', // companion to bread — won't auto-fire, but co-purchased
      spread: 'low', // companion to bread
      fruit: 'low', // banana — companion to milk, the "don't forget" signal
    },
    autopilot: {
      coffee: 'prefill',
      bread: 'prefill',
      milk: 'prefill',
      noodles: 'suggest',
    },
    society_mode: false,
  },
  specs: [
    // Milk + banana bought together (the "don't forget banana" pattern).
    { product_id: 'p-milk-mother-dairy-1l', category: 'milk', cadence_days: 3, last_offset_days: 3, pack_units: 1.0 },
    { product_id: 'p-fruit-banana-6pc', category: 'fruit', cadence_days: 3, last_offset_days: 3, pack_units: 1.0 },
    // Breakfast cluster: bread + butter + jam bought together → all due now.
    { product_id: 'p-bread-britannia-400g', category: 'bread', cadence_days: 4, last_offset_days: 4, pack_units: 1.0 },
    { product_id: 'p-butter-amul-100g', category: 'butter', cadence_days: 4, last_offset_days: 4, pack_units: 1.0 },
    { product_id: 'p-spread-kissan-mixed-fruit-jam-500g', category: 'spread', cadence_days: 8, last_offset_days: 7, pack_units: 1.0 },
    // Coffee every 12 days, due now (brand-locked Nescafé → brand-rigid).
    { product_id: 'p-coffee-nescafe-100g', category: 'coffee', cadence_days: 12, last_offset_days: 11, pack_units: 1.0 },
    // Maggi — a quick dinner standby, due now.
    { product_id: 'p-noodles-maggi-2min-280g', category: 'noodles', cadence_days: 5, last_offset_days: 5, pack_units: 1.0 },
  ],
};

// ── The Vermas — joint family of 6, vegetarian, bulk monthly shops ──────────
// Daily dairy run + monthly bulk + weekend treats. Paneer bought across two
// brands (price-flexible); milk brand-locked (brand-rigid).
const VERMA: Persona = {
  profile: {
    household_id: 'home_verma',
    name: 'The Vermas',
    members: [
      { user_id: 'v1', name: 'Verma Sr.' },
      { user_id: 'v2', name: 'Verma' },
      { user_id: 'v3', name: 'Mrs Verma' },
      { user_id: 'v4', name: 'Beta' },
      { user_id: 'v5', name: 'Beti' },
      { user_id: 'v6', name: 'Dadi' },
    ],
    diet: ['vegetarian'],
    allergies: [],
    brand_locks: { milk: 'Amul Taaza', atta: 'Aashirvaad' },
    substitution_policy: 'same_brand',
    monthly_budget_hint: 12000,
    category_criticality: {
      milk: 'high',
      atta: 'high',
      rice: 'medium',
      oil: 'medium',
      detergent: 'medium',
      curd: 'medium',
      vegetable: 'medium',
      paneer: 'medium',
      chips: 'low',
      soft_drink: 'low',
      popcorn: 'low',
    },
    autopilot: {
      milk: 'prefill',
      atta: 'prefill',
      rice: 'prefill',
      oil: 'prefill',
      detergent: 'prefill',
      curd: 'prefill',
      vegetable: 'suggest',
      paneer: 'suggest',
    },
    society_mode: true,
  },
  specs: [
    // Daily dairy run: milk + curd together, both due (big family burns through it).
    { product_id: 'p-milk-amul-taaza-1l', category: 'milk', cadence_days: 2, last_offset_days: 2, pack_units: 2.0 },
    { product_id: 'p-curd-amul-400g', category: 'curd', cadence_days: 2, last_offset_days: 2, pack_units: 2.0 },
    // Paneer across two brands (Amul ₹95 / FreshDay ₹70) → price-flexible learner.
    { product_id: 'p-paneer-amul-200g', category: 'paneer', cadence_days: 6, last_offset_days: 5, pack_units: 1.0 },
    { product_id: 'p-paneer-fresh-near-expiry-200g', category: 'paneer', cadence_days: 6, last_offset_days: 2, pack_units: 1.0 },
    // Fresh veg run — all due now.
    { product_id: 'p-vegetable-onion-1kg', category: 'vegetable', cadence_days: 4, last_offset_days: 4, pack_units: 2.0 },
    { product_id: 'p-vegetable-potato-1kg', category: 'vegetable', cadence_days: 5, last_offset_days: 5, pack_units: 2.0 },
    { product_id: 'p-vegetable-tomato-1kg', category: 'vegetable', cadence_days: 4, last_offset_days: 4, pack_units: 2.0 },
    // Detergent monthly, due now.
    { product_id: 'p-detergent-surf-excel-1kg', category: 'detergent', cadence_days: 30, last_offset_days: 28, pack_units: 1.0 },
    // Monthly bulk run (well stocked → "already have"): atta + rice + oil same day.
    { product_id: 'p-atta-aashirvaad-5kg', category: 'atta', cadence_days: 30, last_offset_days: 6, pack_units: 2.0 },
    { product_id: 'p-rice-india-gate-basmati-5kg', category: 'rice', cadence_days: 30, last_offset_days: 6, pack_units: 2.0 },
    { product_id: 'p-oil-amul-ghee-1l', category: 'oil', cadence_days: 30, last_offset_days: 6, pack_units: 2.0 },
    // Weekend treats cluster: chips + cola + popcorn together (low crit → co-purchase only).
    { product_id: 'p-chips-lays-classic-90g', category: 'chips', cadence_days: 7, last_offset_days: 5, pack_units: 1.0 },
    { product_id: 'p-soft_drink-coca-cola-2l', category: 'soft_drink', cadence_days: 7, last_offset_days: 5, pack_units: 1.0 },
    { product_id: 'p-popcorn-act2-butter-90g', category: 'popcorn', cadence_days: 7, last_offset_days: 5, pack_units: 1.0 },
  ],
};

// ── Arjun — student in a PG, tiny budget, instant-food + snacks, no rules ───
// Maggi+chips co-occur; noodles spiked during exam season (anomaly "up").
const ARJUN: Persona = {
  profile: {
    household_id: 'home_arjun',
    name: 'Arjun (PG)',
    members: [{ user_id: 'arjun', name: 'Arjun' }],
    diet: ['non_vegetarian'],
    allergies: [],
    brand_locks: {},
    substitution_policy: 'cheaper_ok',
    monthly_budget_hint: 1500,
    category_criticality: {
      noodles: 'high',
      tea: 'high',
      milk: 'medium',
      bread: 'medium',
      chips: 'low', // companion to maggi — the "don't forget" signal
      namkeen: 'low',
    },
    autopilot: {
      noodles: 'prefill',
      tea: 'prefill',
      milk: 'suggest',
      bread: 'suggest',
    },
    society_mode: false,
  },
  specs: [
    // Study-snack cluster: Maggi + chips on the same days. Maggi baseline every 5
    // days but every 2 lately (exam crunch) → anomaly detector flags "up".
    {
      product_id: 'p-noodles-maggi-2min-280g',
      category: 'noodles',
      cadence_days: 5,
      last_offset_days: 2,
      pack_units: 1.0,
      recent_cadence_days: 2,
      recent_count: 3,
    },
    { product_id: 'p-chips-lays-classic-90g', category: 'chips', cadence_days: 3, last_offset_days: 2, pack_units: 1.0 },
    { product_id: 'p-namkeen-haldiram-peanut-sev-200g', category: 'namkeen', cadence_days: 6, last_offset_days: 6, pack_units: 1.0 },
    // Chai cluster: tea + milk + bread, all due now.
    { product_id: 'p-tea-tata-gold-250g', category: 'tea', cadence_days: 12, last_offset_days: 11, pack_units: 1.0 },
    { product_id: 'p-milk-mother-dairy-1l', category: 'milk', cadence_days: 4, last_offset_days: 4, pack_units: 1.0 },
    { product_id: 'p-bread-britannia-400g', category: 'bread', cadence_days: 5, last_offset_days: 5, pack_units: 1.0 },
  ],
};

// ── Dadi & Dada — elderly couple, steady staples, brand-loyal, some health ──
// Brand-locked (Nandini milk, Tata Tea, Colgate). Cohort-similar to the Sharmas
// (both vegetarian, 2–3 members, mid budget) → they buy tea the Sharmas don't,
// the Sharmas buy coffee/paneer they don't → mutual "households like yours" recs.
// Dada's been drinking more chai lately → tea anomaly "up".
const ELDERS: Persona = {
  profile: {
    household_id: 'home_elders',
    name: 'Dadi & Dada',
    members: [
      { user_id: 'dadi', name: 'Dadi' },
      { user_id: 'dada', name: 'Dada' },
    ],
    diet: ['vegetarian'],
    allergies: [],
    brand_locks: { milk: 'Nandini', tea: 'Tata Tea', toothpaste: 'Colgate' },
    substitution_policy: 'same_brand',
    monthly_budget_hint: 4000,
    category_criticality: {
      milk: 'high',
      tea: 'high',
      atta: 'high',
      curd: 'medium',
      toothpaste: 'medium',
      ors: 'medium',
      tissues: 'medium',
    },
    autopilot: {
      milk: 'prefill',
      tea: 'prefill',
      atta: 'prefill',
      curd: 'prefill',
      toothpaste: 'prefill',
      ors: 'suggest',
      tissues: 'suggest',
    },
    society_mode: true,
  },
  specs: [
    // Daily milk + curd run, both due now.
    { product_id: 'p-milk-nandini-1l', category: 'milk', cadence_days: 2, last_offset_days: 2, pack_units: 1.0 },
    { product_id: 'p-curd-amul-400g', category: 'curd', cadence_days: 4, last_offset_days: 4, pack_units: 1.0 },
    // Tea baseline every 12 days, every 3 lately (Dada's winter chai habit) →
    // anomaly "up". Brand-locked Tata → brand-rigid. Due now.
    {
      product_id: 'p-tea-tata-gold-250g',
      category: 'tea',
      cadence_days: 12,
      last_offset_days: 3,
      pack_units: 1.0,
      recent_cadence_days: 3,
      recent_count: 3,
    },
    // Atta monthly, due now (thin observations → cohort-rate fallback).
    { product_id: 'p-atta-aashirvaad-5kg', category: 'atta', cadence_days: 30, last_offset_days: 28, pack_units: 1.0 },
    // Toothpaste monthly, due now, brand-locked Colgate.
    { product_id: 'p-toothpaste-colgate-100g', category: 'toothpaste', cadence_days: 30, last_offset_days: 28, pack_units: 1.0 },
    // Occasional health + household items, due now.
    { product_id: 'p-ors-electral-200ml', category: 'ors', cadence_days: 14, last_offset_days: 13, pack_units: 1.0 },
    { product_id: 'p-tissues-origami-100pull', category: 'tissues', cadence_days: 12, last_offset_days: 11, pack_units: 1.0 },
  ],
};

export const PERSONAS: Persona[] = [PRIYA, VERMA, ARJUN, ELDERS];
