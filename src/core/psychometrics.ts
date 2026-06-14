// Second-order psychology — metrics DERIVED FROM the first-order signals and the
// raw streams, the "judge more, compute more" layer. These read what the user is
// THINKING vs what they DO, and each one is meant to ACT on the feed:
//   price_sensitivity        buys below the category shelf-average? → lead with value
//   intention_behaviour_gap  reaches for fresh in-app more than they buy? → nudge
//   decision_fatigue         lots of recent removes/swaps? → trim the feed
//   impulsivity              browse/late-night adds vs planned digest adds
//   effort_preference        appetite for ready/quick food → a "quick" shelf
//   waste_sensitivity        pulls back perishables? → suggest less perishable
//   routine_ratio            share of adds that are routine digest acceptances
//   novelty_by_category      first-time-buy rate per category → gate "discover"
//   beneficiary_mix          who the basket is for (kids / elders / adults)
// Pure + deterministic: same inputs + same `now` → same metrics.
import type { InteractionEvent, Product, PurchaseEvent, SkipEvent } from './types';
import { productInsight } from './product-attributes';

export interface Psychometrics {
  /** 0..1 — higher = buys below the category's shelf average (value-driven). */
  price_sensitivity: number;
  /** -1..1 — positive = expresses more fresh intent in-app than they purchase. */
  intention_behaviour_gap: number;
  /** 0..1 — higher = lots of recent removes/swaps (overloaded / unsure). */
  decision_fatigue: number;
  /** 0..1 — higher = buys on impulse (browse / late-night) vs planned routine. */
  impulsivity: number;
  /** 0..1 — higher = leans on ready/quick food (time-poor). */
  effort_preference: number;
  /** 0..1 — higher = pulls back perishables (waste-averse). */
  waste_sensitivity: number;
  /** 0..1 — share of adds that are routine digest acceptances (maintenance). */
  routine_ratio: number;
  /** 0..1 — share of adds from goal-directed flows (intent / recipe / ghar). */
  mission_ratio: number;
  /** category → 0..1 first-time-buy rate (1 = always tries new, 0 = rebuys same). */
  novelty_by_category: Record<string, number>;
  /** beneficiary archetype → share of the basket (kids / elders / adults). */
  beneficiary_mix: Record<string, number>;
}

export interface PsychoInput {
  purchases: PurchaseEvent[];
  interactions: InteractionEvent[];
  skips: SkipEvent[];
  products: Product[];
  now: Date;
  /** Household size — gates beneficiary attribution (solo → "you"). */
  members: number;
  /** Inferred life-stage label — only a family is credited "kids", etc. */
  lifeStage: string;
}

const DAY = 86_400_000;
const FRESH_AT = 0.7;
const MIN_SAMPLE = 3;
const KID = new Set(['chips', 'namkeen', 'biscuits', 'chocolate', 'popcorn', 'ice_cream', 'noodles', 'soft_drink']);
const ELDER = new Set(['ors', 'thermometer', 'tea', 'tissues']);

function daysAgo(iso: string, now: Date): number {
  return (now.getTime() - new Date(iso).getTime()) / DAY;
}
function within(iso: string, now: Date, lo: number, hi: number): boolean {
  const d = daysAgo(iso, now);
  return d >= lo && d < hi;
}
function isLateNight(iso: string): boolean {
  const h = new Date(iso).getUTCHours();
  return h >= 22 || h < 5;
}
function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}
function round2(x: number): number {
  return Math.round(x * 100) / 100;
}
function unitPrice(p: Product): number {
  return p.price_inr / Math.max(0.25, p.pack_units);
}
function median(xs: number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? (s[mid] ?? 0) : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2;
}

export function derivePsychometrics(input: PsychoInput): Psychometrics {
  const byId = new Map(input.products.map((p) => [p.product_id, p]));
  const { purchases, interactions, skips, products, now } = input;
  return {
    price_sensitivity: priceSensitivity(purchases, byId, products, now),
    intention_behaviour_gap: intentionGap(interactions, purchases, byId, now),
    decision_fatigue: decisionFatigue(interactions, now),
    impulsivity: impulsivity(interactions, now),
    effort_preference: effortPreference(purchases, byId, now),
    waste_sensitivity: wasteSensitivity(interactions, skips, byId, now),
    routine_ratio: routineRatio(interactions, now),
    mission_ratio: missionRatio(interactions, now),
    novelty_by_category: noveltyByCategory(purchases, byId, now),
    beneficiary_mix: beneficiaryMix(purchases, byId, now, input.members, input.lifeStage),
  };
}

// Goal-directed shopping (a recipe, a stated intent, a group order) vs routine
// digest acceptance. High = "I shop with a specific goal", low = "I restock".
const MISSION_SOURCES = new Set(['intent', 'recipe', 'ghar']);
function missionRatio(interactions: InteractionEvent[], now: Date): number {
  const adds = interactions.filter((e) => e.kind === 'add' && within(e.at, now, 0, 30));
  if (adds.length < MIN_SAMPLE) return 0;
  return round2(adds.filter((e) => e.source && MISSION_SOURCES.has(e.source)).length / adds.length);
}

// Buys below the category shelf-average → value-driven.
function priceSensitivity(purchases: PurchaseEvent[], byId: Map<string, Product>, products: Product[], now: Date): number {
  const catPrices = new Map<string, number[]>();
  for (const p of products) {
    const arr = catPrices.get(p.category) ?? [];
    arr.push(unitPrice(p));
    catPrices.set(p.category, arr);
  }
  const hh = new Map<string, number[]>();
  for (const e of purchases) {
    if (!within(e.purchased_at, now, 0, 60)) continue;
    const p = byId.get(e.product_id);
    if (!p) continue;
    const arr = hh.get(p.category) ?? [];
    arr.push(unitPrice(p));
    hh.set(p.category, arr);
  }
  const contribs: number[] = [];
  for (const [cat, prices] of hh) {
    if (prices.length < 2) continue;
    const catMed = median(catPrices.get(cat) ?? []);
    if (catMed <= 0) continue;
    contribs.push(clamp01(1 - prices.reduce((s, x) => s + x, 0) / prices.length / catMed));
  }
  if (contribs.length === 0) return 0;
  return round2(contribs.reduce((s, x) => s + x, 0) / contribs.length);
}

// Fresh intent in-app (adds) vs fresh behaviour (purchases).
function intentionGap(interactions: InteractionEvent[], purchases: PurchaseEvent[], byId: Map<string, Product>, now: Date): number {
  const isFresh = (id: string | undefined): boolean => {
    if (!id) return false;
    const p = byId.get(id);
    return p ? productInsight(p).health_score >= FRESH_AT : false;
  };
  const adds = interactions.filter((e) => e.kind === 'add' && within(e.at, now, 0, 30) && e.product_id);
  const buys = purchases.filter((e) => within(e.purchased_at, now, 0, 30));
  if (adds.length < MIN_SAMPLE || buys.length < MIN_SAMPLE) return 0;
  const wants = adds.filter((e) => isFresh(e.product_id)).length / adds.length;
  const eats = buys.filter((e) => isFresh(e.product_id)).length / buys.length;
  return round2(wants - eats);
}

// Recent removes + swaps = churn.
function decisionFatigue(interactions: InteractionEvent[], now: Date): number {
  let churn = 0;
  for (const e of interactions) {
    if (!within(e.at, now, 0, 14)) continue;
    if (e.kind === 'remove' || e.kind === 'swap') churn += 1;
  }
  return round2(1 - Math.exp(-0.4 * churn));
}

// Off-routine adds (browse/feed) and late-night adds → impulse.
function impulsivity(interactions: InteractionEvent[], now: Date): number {
  const adds = interactions.filter((e) => e.kind === 'add' && within(e.at, now, 0, 30));
  if (adds.length < MIN_SAMPLE) return 0;
  const nonRoutine = adds.filter((e) => e.source && e.source !== 'digest').length;
  const late = adds.filter((e) => isLateNight(e.at)).length;
  return round2(clamp01(0.7 * (nonRoutine / adds.length) + 0.3 * (late / adds.length)));
}

// Time-poverty = "avoids cooking from scratch". Of the household's MEAL-prep
// choices, what share are quick-cook shortcuts (noodles, pasta, soup) vs real
// cooking (rice, atta, oil, vegetables)? Ready-to-eat staples (milk, bread,
// fruit, snacks) are NEUTRAL — everyone buys them, so they'd just inflate the
// signal. Scratch-cooking families score low; instant-food students score high.
function effortPreference(purchases: PurchaseEvent[], byId: Map<string, Product>, now: Date): number {
  let quick = 0;
  let cook = 0;
  for (const e of purchases) {
    if (!within(e.purchased_at, now, 0, 30)) continue;
    const p = byId.get(e.product_id);
    if (!p) continue;
    const pe = productInsight(p).prep_effort;
    if (pe === 'quick') quick += 1;
    else if (pe === 'cook') cook += 1;
  }
  const meals = quick + cook;
  if (meals < MIN_SAMPLE) return 0;
  return round2(quick / meals);
}

// Of the items the household pulled back (removes + skips), the perishable share.
function wasteSensitivity(interactions: InteractionEvent[], skips: SkipEvent[], byId: Map<string, Product>, now: Date): number {
  const negs: string[] = [];
  for (const e of interactions) {
    if ((e.kind === 'remove' || e.kind === 'skip') && e.product_id && within(e.at, now, 0, 45)) negs.push(e.product_id);
  }
  for (const s of skips) {
    if (within(s.created_at, now, 0, 45)) negs.push(s.product_id);
  }
  if (negs.length < 2) return 0;
  const per = negs.filter((id) => byId.get(id)?.perishable).length;
  return round2(per / negs.length);
}

// Digest-add share of recent adds — high = a maintenance shopper who accepts the routine.
function routineRatio(interactions: InteractionEvent[], now: Date): number {
  const adds = interactions.filter((e) => e.kind === 'add' && within(e.at, now, 0, 30));
  if (adds.length < MIN_SAMPLE) return 0.5;
  return round2(adds.filter((e) => e.source === 'digest').length / adds.length);
}

// Per-category first-time-buy rate — rigid (rebuys same) vs exploratory.
function noveltyByCategory(purchases: PurchaseEvent[], byId: Map<string, Product>, now: Date): Record<string, number> {
  const seen = new Set<string>();
  const total = new Map<string, number>();
  const first = new Map<string, number>();
  for (const e of [...purchases].sort((a, b) => a.purchased_at.localeCompare(b.purchased_at))) {
    const cat = byId.get(e.product_id)?.category;
    if (within(e.purchased_at, now, 0, 60) && cat) {
      total.set(cat, (total.get(cat) ?? 0) + 1);
      if (!seen.has(e.product_id)) first.set(cat, (first.get(cat) ?? 0) + 1);
    }
    seen.add(e.product_id);
  }
  const out: Record<string, number> = {};
  for (const [cat, t] of total) out[cat] = round2((first.get(cat) ?? 0) / t);
  return out;
}

// Who the basket is for. Category archetypes are only CREDITED to kids/elders
// when the household structure supports it — otherwise a solo student's snacks
// would read as "for the kids". A 1-person household is simply "you".
function beneficiaryMix(
  purchases: PurchaseEvent[],
  byId: Map<string, Product>,
  now: Date,
  members: number,
  lifeStage: string,
): Record<string, number> {
  const hasKids = lifeStage === 'family_with_kids';
  const hasElder = lifeStage === 'elderly';
  const selfKey = members <= 1 ? 'you' : 'adults';
  let kids = 0;
  let elders = 0;
  let base = 0;
  for (const e of purchases) {
    if (!within(e.purchased_at, now, 0, 60)) continue;
    const cat = byId.get(e.product_id)?.category;
    if (!cat) continue;
    if (KID.has(cat) && hasKids) kids += 1;
    else if (ELDER.has(cat) && hasElder) elders += 1;
    else base += 1;
  }
  const total = kids + elders + base;
  if (total === 0) return {};
  const out: Record<string, number> = {};
  if (kids) out.kids = round2(kids / total);
  if (elders) out.elders = round2(elders / total);
  if (base) out[selfKey] = round2(base / total);
  return out;
}
