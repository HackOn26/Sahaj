// Domain types — the single source of truth (CLAUDE.md). Every external input
// is validated against these zod schemas at the API boundary. Keep this file
// free of I/O and business logic.
import { z } from 'zod';

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

/** ISO-8601 date string. Kept permissive so values from any adapter validate. */
export const ISODate = z.string().min(1);

export const Diet = z.enum([
  'vegetarian',
  'vegan',
  'eggetarian',
  'non_vegetarian',
  'jain',
]);
export type Diet = z.infer<typeof Diet>;

/**
 * Granular product category. Brand locks, criticality and autopilot are keyed
 * by these. Kept as a closed enum so the solver's brand-lock and criticality
 * logic is statically reliable.
 */
export const CATEGORIES = [
  'milk',
  'bread',
  'atta',
  'rice',
  'oil',
  'butter',
  'cheese',
  'curd',
  'paneer',
  'spread',
  'eggs',
  'chips',
  'namkeen',
  'biscuits',
  'chocolate',
  'popcorn',
  'dryfruit',
  'soft_drink',
  'juice',
  'water',
  'coffee',
  'tea',
  'noodles',
  'pasta',
  'soup',
  'ice_cream',
  'dessert',
  'fruit',
  'vegetable',
  'toothpaste',
  'soap',
  'shampoo',
  'sanitizer',
  'handwash',
  'detergent',
  'cleaner',
  'tissues',
  'disposables',
  'ice',
  'thermometer',
  'ors',
  'stationery',
] as const;

export const Category = z.enum(CATEGORIES);
export type Category = z.infer<typeof Category>;

export const Criticality = z.enum(['high', 'medium', 'low']);
export type Criticality = z.infer<typeof Criticality>;

export const SubstitutionPolicy = z.enum([
  'exact_only',
  'same_brand',
  'cheaper_ok',
  'ask_before_substitute',
]);
export type SubstitutionPolicy = z.infer<typeof SubstitutionPolicy>;

export const AutopilotLevel = z.enum(['off', 'suggest', 'prefill']);
export type AutopilotLevel = z.infer<typeof AutopilotLevel>;

export const ItemSource = z.enum(['intent', 'browse', 'ghar', 'pantry', 'manual', 'digest']);
export type ItemSource = z.infer<typeof ItemSource>;

export const IntentSource = z.enum([
  'in_app_text',
  'screenshot',
  'whatsapp',
  'digest',
  'voice',
]);
export type IntentSource = z.infer<typeof IntentSource>;

export const SwapAxis = z.enum(['cheaper', 'premium', 'usual', 'bigger_pack']);
export type SwapAxis = z.infer<typeof SwapAxis>;

// ---------------------------------------------------------------------------
// §4 Domain types
// ---------------------------------------------------------------------------

export const HouseholdMember = z.object({
  user_id: z.string(),
  name: z.string(),
  diet: z.array(Diet).optional(),
  allergies: z.array(z.string()).optional(),
  spending_limit: z.number().optional(),
});
export type HouseholdMember = z.infer<typeof HouseholdMember>;

export const HouseholdProfile = z.object({
  household_id: z.string(),
  members: z.array(HouseholdMember),
  diet: z.array(Diet),
  allergies: z.array(z.string()),
  brand_locks: z.record(z.string(), z.string()),
  substitution_policy: SubstitutionPolicy,
  monthly_budget_hint: z.number(),
  category_criticality: z.record(z.string(), Criticality),
  autopilot: z.record(z.string(), AutopilotLevel),
  /** Society mode — opt into pooled delivery for ₹0 delivery fee (simulated). */
  society_mode: z.boolean().optional().default(false),
  /** Display name for the household (powers the persona switcher). */
  name: z.string().optional(),
});
export type HouseholdProfile = z.infer<typeof HouseholdProfile>;

export const PantryState = z.object({
  household_id: z.string(),
  sku: z.string(),
  est_stock_units: z.number(),
  consumption_rate_per_day: z.number(),
  rate_confidence: z.number(),
  last_observed: ISODate,
  p_stockout_next_cycle: z.number(),
});
export type PantryState = z.infer<typeof PantryState>;

export const FeedbackRule = z.object({
  household_id: z.string(),
  product_id: z.string(),
  rule: z.enum(['avoid', 'warn']),
  reason: z.string(),
  severity: Criticality,
  scope: z.literal('household'),
  created_at: ISODate,
});
export type FeedbackRule = z.infer<typeof FeedbackRule>;

export const MissionSpec = z.object({
  occasion: z.string(),
  servings: z.number().optional(),
  constraints: z.object({
    budget_inr: z.number().optional(),
    dietary: z.array(Diet),
    deadline_min: z.number().optional(),
  }),
  explicit_items: z.array(z.string()),
  exclusions_from_rules: z.array(z.string()),
  source: IntentSource,
});
export type MissionSpec = z.infer<typeof MissionSpec>;

export const Product = z.object({
  product_id: z.string(),
  name: z.string(),
  category: Category,
  need_slots: z.array(z.string()),
  brand: z.string(),
  price_inr: z.number(),
  unit_size: z.string(),
  /** Pack size normalized to consumption units (e.g. 1L milk = 1.0). */
  pack_units: z.number(),
  stock_at_store: z.number(),
  expiry_date: ISODate.optional(),
  perishable: z.boolean(),
  diet_tags: z.array(Diet),
  allergen_tags: z.array(z.string()),
  rating: z.number(),
  complaint_rate: z.number(),
});
export type Product = z.infer<typeof Product>;

export const Swap = z.object({
  product_id: z.string(),
  axis: SwapAxis,
  delta_inr: z.number(),
});
export type Swap = z.infer<typeof Swap>;

export const CartChecks = z.object({
  in_stock: z.boolean(),
  allergy_safe: z.boolean(),
  budget_fit: z.boolean(),
  fresh: z.boolean(),
});
export type CartChecks = z.infer<typeof CartChecks>;

export const CartLine = z.object({
  product_id: z.string(),
  qty: z.number(),
  why: z.string(),
  confidence: z.number(),
  /** 'add' = pre-checked, 'suggest' = autopilot=suggest "Add?" affordance. */
  channel: z.enum(['add', 'suggest']).default('add'),
  checks: CartChecks,
  swaps: z.array(Swap),
  slot: z.string().optional(),
  source_tag: z.string().optional(),
  /** Where this item was added from */
  item_source: ItemSource.optional(),
  warn: z.object({ reason: z.string() }).optional(),
  /** User ID who requested this item (for group shopping). */
  requested_by: z.string().optional(),
  /** Group name if from WhatsApp group. */
  from_group: z.string().optional(),
});
export type CartLine = z.infer<typeof CartLine>;

export const HaveAlready = z.object({
  product_id: z.string(),
  note: z.string(),
});
export type HaveAlready = z.infer<typeof HaveAlready>;

export const Totals = z.object({
  items: z.number(),
  delivery_fee: z.number(),
  handling_fee: z.number(),
  platform_fee: z.number(),
  payable: z.number(),
});
export type Totals = z.infer<typeof Totals>;

/**
 * Budget-repair summary (§5.3 step 5) — what the solver changed to fit the
 * mission budget. Surfaced so the UI can show the repair, not fabricate it.
 */
export const BudgetRepair = z.object({
  /** Payable before any repair (over budget). */
  pre_payable: z.number(),
  budget_inr: z.number(),
  swaps: z.array(z.object({ from_name: z.string(), to_name: z.string(), saved: z.number() })),
  dropped: z.array(z.object({ name: z.string() })),
});
export type BudgetRepair = z.infer<typeof BudgetRepair>;

export const RestockSuggestion = z.object({
  product_id: z.string(),
  product_name: z.string(),
  reason: z.string(),
  urgency: z.enum(['critical', 'soon', 'suggested']),
  estimated_runout_hours: z.number(),
  last_bought_days_ago: z.number(),
  avg_restock_interval_days: z.number(),
});
export type RestockSuggestion = z.infer<typeof RestockSuggestion>;

export const DraftBasket = z.object({
  household_id: z.string(),
  mission: MissionSpec,
  lines: z.array(CartLine),
  have_already: z.array(HaveAlready),
  restock_suggestions: z.array(RestockSuggestion).optional(),
  completeness_pct: z.number(),
  totals: Totals,
  created_at: ISODate,
  repair: BudgetRepair.optional(),
});
export type DraftBasket = z.infer<typeof DraftBasket>;

export const Order = z.object({
  order_id: z.string(),
  household_id: z.string(),
  lines: z.array(CartLine),
  totals: Totals,
  confirmed_at: ISODate,
});
export type Order = z.infer<typeof Order>;

export const SkuDemand = z.object({
  sku: z.string(),
  expected_units: z.number(),
  p10: z.number(),
  p90: z.number(),
});
export type SkuDemand = z.infer<typeof SkuDemand>;

export const OpsForecast = z.object({
  pincode: z.string(),
  horizon_hours: z.literal(48),
  sku_demand: z.array(SkuDemand),
});
export type OpsForecast = z.infer<typeof OpsForecast>;

// ---------------------------------------------------------------------------
// Supporting types (purchase history, parse failures)
// ---------------------------------------------------------------------------

/**
 * One purchase of a SKU by a household. The state engine consumes a stream of
 * these to learn consumption rates. (In AWS mode these are derived from orders;
 * see docs/DECISIONS.md.)
 */
export const PurchaseEvent = z.object({
  household_id: z.string(),
  product_id: z.string(),
  /** Pack size of this purchase in consumption units. */
  pack_units: z.number(),
  category: Category,
  purchased_at: ISODate,
});
export type PurchaseEvent = z.infer<typeof PurchaseEvent>;

/** A line removed from a digest before confirm dampens its learned cadence. */
export const SkipEvent = z.object({
  household_id: z.string(),
  product_id: z.string(),
  created_at: ISODate,
});
export type SkipEvent = z.infer<typeof SkipEvent>;

/**
 * A single in-app reaction. This is the event-sourced stream the behavioural
 * signals are derived from — so the system's "understanding" of a household
 * updates as the user actually acts in the app, not just when they buy. Cheap,
 * append-only; the materialised HouseholdSignals are a derived projection.
 */
export const InteractionKind = z.enum(['view', 'add', 'remove', 'skip', 'swap', 'confirm']);
export type InteractionKind = z.infer<typeof InteractionKind>;

export const InteractionEvent = z.object({
  household_id: z.string(),
  kind: InteractionKind,
  product_id: z.string().optional(),
  category: z.string().optional(),
  /** Where the reaction happened: 'browse' | 'feed' | 'digest' | 'intent' | 'ghar' | … */
  source: z.string().optional(),
  at: ISODate,
});
export type InteractionEvent = z.infer<typeof InteractionEvent>;

/** Returned by the LLM parse layer when input cannot be turned into a spec. */
export const ParseFailed = z.object({
  kind: z.literal('parse_failed'),
  reason: z.string(),
  clarify: z.string(),
});
export type ParseFailed = z.infer<typeof ParseFailed>;

/**
 * Typed output of feedback parsing. The LLM describes the target (category /
 * brand hint) but never names a SKU; the deterministic feedback service
 * resolves it to product_ids (invariant #2).
 */
export const FeedbackExtraction = z.object({
  rule: z.enum(['avoid', 'warn']),
  target: z.object({
    category: z.string().optional(),
    brand: z.string().optional(),
    name_hint: z.string().optional(),
  }),
  reason: z.string(),
  severity: Criticality,
});
export type FeedbackExtraction = z.infer<typeof FeedbackExtraction>;

export function isParseFailed(value: unknown): value is ParseFailed {
  return ParseFailed.safeParse(value).success;
}

/** Shape of the generated `data/seed.json`. */
export const SeedFile = z.object({
  generated_at: ISODate,
  seed_now: ISODate,
  products: z.array(Product),
  households: z.array(HouseholdProfile),
  order_history: z.array(PurchaseEvent),
});
export type SeedFile = z.infer<typeof SeedFile>;

/** Lookup criticality for a category, defaulting to medium. */
export function criticalityFor(
  profile: HouseholdProfile,
  category: string,
): Criticality {
  return profile.category_criticality[category] ?? 'medium';
}

/** Lookup autopilot level for a category, defaulting to prefill. */
export function autopilotFor(
  profile: HouseholdProfile,
  category: string,
): AutopilotLevel {
  return profile.autopilot[category] ?? 'prefill';
}
