// Typed client-side fetch helpers for the API routes. Used by the UI screens.
import type {
  DraftBasket,
  FeedbackRule,
  HouseholdProfile,
  OpsForecast,
  Order,
  PantryState,
  ParseFailed,
} from '@/core/types';

export interface ProductLite {
  product_id: string;
  name: string;
  brand: string;
  category: string;
  price_inr: number;
  unit_size: string;
  perishable: boolean;
  expiry_date: string | null;
  rating?: number;
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return (await res.json()) as T;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return (await res.json()) as T;
}

export interface IntentResult {
  ok: boolean;
  draft?: DraftBasket;
  parseFailed?: ParseFailed;
}

export interface HouseholdSummary {
  household_id: string;
  label: string;
  members: number;
  diet: string[];
  monthly_budget_hint: number;
  society_mode: boolean;
}

export interface SuggestionLine {
  product_id: string;
  name: string;
  brand: string;
  price_inr: number;
  unit_size: string;
  reason: string;
  confidence: number;
}

export interface IntelligenceReport {
  reorder: Array<{
    product_id: string;
    name: string;
    category: string;
    reorder_point: number;
    safety_stock: number;
    lead_demand: number;
    service_level: number;
    days_cover: number;
    reorder_now: boolean;
  }>;
  pack_fit: Array<{
    product_id: string;
    name: string;
    category: string;
    days_per_pack: number;
    reorders_per_month: number;
    ideal_pack_units: number;
    verdict: 'too_small' | 'good' | 'too_big';
    waste_risk: number;
    rationale: string;
  }>;
  elasticity: Array<{
    category: string;
    purchases: number;
    brand_loyalty: number;
    dominant_brand: string | null;
    price_spread: number;
    verdict: 'brand_rigid' | 'price_flexible' | 'mixed';
  }>;
  recommendations: Array<{
    category: string;
    cohort_share: number;
    similar_count: number;
    reason: string;
  }>;
  anomalies: Array<{
    product_id: string;
    name: string;
    baseline_rate: number;
    recent_rate: number;
    ratio: number;
    direction: 'up' | 'down' | 'stable';
    significant: boolean;
  }>;
}

export interface TripItemView {
  product_id: string;
  name: string;
  category: string;
  days_low: number;
  days_mid: number;
  days_high: number;
  confidence: number;
}

export interface TripForecast {
  days_until: number | null;
  predicted_date: string | null;
  item_count: number;
  items: TripItemView[];
}

export interface RecipeView {
  id: string;
  name: string;
  cuisine: string;
  serves: number;
  ingredients: string[];
  hero: string;
}

import type { HouseholdSignals } from '@/core/signals';
export type SignalsView = HouseholdSignals;

export interface FeedItemView extends ProductLite {
  health_score: number;
  prep_effort: 'ready' | 'quick' | 'cook';
  reason?: string;
}
export interface FeedShelfView {
  id: 'running_low' | 'value' | 'quick' | 'regulars' | 'hosting' | 'fresh_nudge' | 'together' | 'cohort' | 'discover';
  title: string;
  subtitle: string;
  items: FeedItemView[];
}
export interface FeedView {
  shelves: FeedShelfView[];
}

export interface BudgetPaceView {
  monthly_budget: number;
  spent_this_month: number;
  pct_used: number;
  day_of_month: number;
  days_in_month: number;
  days_left: number;
  expected_by_now: number;
  projected_month_end: number;
  pace: 'under' | 'on_track' | 'over';
  orders_this_month: number;
  typical_trip: number;
}

export interface AutopilotTrust {
  category: string;
  observations: number;
  regularity: number;
  coverage: number;
  trust: number;
  current_level: 'off' | 'suggest' | 'prefill';
  recommended_level: 'off' | 'suggest' | 'prefill';
  status: 'promote' | 'demote' | 'hold';
  rationale: string;
}

export const api = {
  getCatalog: () => getJson<ProductLite[]>('/api/catalog'),
  getDigest: () => getJson<DraftBasket | null>('/api/digest'),
  generateDigest: () => postJson<DraftBasket>('/api/digest/generate', {}),
  removeLine: (productId: string) => postJson<DraftBasket>('/api/basket/remove', { product_id: productId }),
  swap: (lineProductId: string, swapProductId: string) =>
    postJson<DraftBasket>('/api/basket/swap', {
      line_product_id: lineProductId,
      swap_product_id: swapProductId,
    }),
  confirm: () => postJson<Order>('/api/basket/confirm', { confirm: true }),
  addItem: async (productId: string): Promise<{ ok: boolean; draft?: DraftBasket; error?: string }> => {
    const res = await fetch('/api/basket/add', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ product_id: productId }),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: typeof data?.error === 'string' ? data.error : `add → ${res.status}` };
    return { ok: true, draft: data as DraftBasket };
  },
  updateQuantity: async (productId: string, quantity: number): Promise<{ ok: boolean; draft?: DraftBasket; error?: string }> => {
    const res = await fetch('/api/basket/update-quantity', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ productId, quantity }),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: typeof data?.error === 'string' ? data.error : `update → ${res.status}` };
    return { ok: true, draft: data.draft as DraftBasket };
  },
  getHousehold: () =>
    getJson<{ profile: HouseholdProfile; pantry: PantryState[]; rules: FeedbackRule[] }>('/api/household'),
  getForecast: (pincode: string) => getJson<OpsForecast>(`/api/ops/forecast?pincode=${encodeURIComponent(pincode)}`),
  getOrders: () => getJson<Order[]>('/api/orders'),
  reorder: (orderId: string) => postJson<DraftBasket>('/api/basket/reorder', { order_id: orderId }),
  resolveBudget: (budgetInr: number) => postJson<DraftBasket>('/api/basket/resolve-budget', { budget_inr: budgetInr }),
  listHouseholds: () =>
    getJson<{ households: HouseholdSummary[]; active: string }>('/api/household/list'),
  switchHousehold: (householdId: string) =>
    postJson<{ active: string }>('/api/household/switch', { household_id: householdId }),
  createHousehold: (input: {
    name: string;
    member_count: number;
    diet: string[];
    allergies: string[];
  }) => postJson<{ household_id: string; profile: HouseholdProfile }>('/api/household/create', input),
  applyPantryScan: (entries: { sku: string; state: 'plenty' | 'low' | 'none' }[]) =>
    postJson<{ ok: boolean }>('/api/household/pantry-scan', { entries }),
  getSuggestions: () => getJson<{ suggestions: SuggestionLine[] }>('/api/basket/suggestions'),
  getTrip: () => getJson<TripForecast>('/api/trip'),
  getIntelligence: () => getJson<IntelligenceReport>('/api/intelligence'),
  getRecipes: () => getJson<{ recipes: RecipeView[] }>('/api/recipes'),
  cookRecipe: (recipeId: string, servings?: number) =>
    postJson<DraftBasket>('/api/recipe/cook', { recipe_id: recipeId, servings }),
  previewRecipe: (recipeId: string, servings?: number) =>
    postJson<DraftBasket>('/api/recipe/preview', { recipe_id: recipeId, servings }),
  addRecipeSelection: (recipeId: string, productIds: string[], servings?: number) =>
    postJson<DraftBasket>('/api/recipe/add', { recipe_id: recipeId, product_ids: productIds, servings }),
  getAutopilot: () => getJson<{ trust: AutopilotTrust[] }>('/api/autopilot'),
  getBudget: () => getJson<BudgetPaceView>('/api/budget'),
  getFeed: () => getJson<FeedView>('/api/feed'),
  getSignals: () => getJson<SignalsView>('/api/signals'),
  recordInteraction: (input: {
    kind: 'view' | 'add' | 'remove' | 'skip' | 'swap' | 'confirm';
    product_id?: string;
    category?: string;
    source?: string;
  }) => postJson<{ ok: boolean }>('/api/interaction', input),
  graduateAutopilot: (category: string, level: 'off' | 'suggest' | 'prefill') =>
    postJson<{ category: string; level: string }>('/api/autopilot/graduate', { category, level }),
  markEmpty: (productId: string) =>
    postJson<{ ok: boolean }>('/api/pantry/mark-empty', { product_id: productId }),
  putHousehold: async (profile: HouseholdProfile): Promise<HouseholdProfile> => {
    const res = await fetch('/api/household', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(profile),
    });
    if (!res.ok) throw new Error(`PUT /api/household → ${res.status}`);
    return (await res.json()) as HouseholdProfile;
  },
  initBasket: async (): Promise<DraftBasket> => {
    const res = await fetch('/api/basket/init', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
    });
    if (!res.ok) throw new Error(`POST /api/basket/init → ${res.status}`);
    return (await res.json()) as DraftBasket;
  },
  postIntent: async (body: {
    text?: string;
    image_b64?: string;
    source: string;
    servings?: number;
  }): Promise<IntentResult> => {
    const res = await fetch('/api/intent', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (res.status === 422 && data?.kind === 'parse_failed') {
      return { ok: false, parseFailed: data as ParseFailed };
    }
    if (!res.ok) throw new Error(`POST /api/intent → ${res.status}`);
    return { ok: true, draft: data as DraftBasket };
  },
  postFeedback: async (
    text: string,
  ): Promise<{ ok: boolean; rules?: FeedbackRule[]; parseFailed?: ParseFailed }> => {
    const res = await fetch('/api/feedback', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    const data = await res.json();
    if (res.status === 422 && data?.kind === 'parse_failed') {
      return { ok: false, parseFailed: data as ParseFailed };
    }
    if (!res.ok) throw new Error(`POST /api/feedback → ${res.status}`);
    return { ok: true, rules: data as FeedbackRule[] };
  },
  postWhatsapp: async (
    groupMsg: string,
  ): Promise<{ ok: boolean; draft?: DraftBasket; parseFailed?: ParseFailed }> => {
    const res = await fetch('/api/adapters/whatsapp', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ group_msg: groupMsg }),
    });
    const data = await res.json();
    if (res.status === 422 && data?.kind === 'parse_failed') {
      return { ok: false, parseFailed: data as ParseFailed };
    }
    if (!res.ok) throw new Error(`POST /api/adapters/whatsapp → ${res.status}`);
    return { ok: true, draft: data as DraftBasket };
  },
};
