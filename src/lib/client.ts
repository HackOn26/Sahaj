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
  getHousehold: () =>
    getJson<{ profile: HouseholdProfile; pantry: PantryState[]; rules: FeedbackRule[] }>('/api/household'),
  getForecast: (pincode: string) => getJson<OpsForecast>(`/api/ops/forecast?pincode=${encodeURIComponent(pincode)}`),
  putHousehold: async (profile: HouseholdProfile): Promise<HouseholdProfile> => {
    const res = await fetch('/api/household', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(profile),
    });
    if (!res.ok) throw new Error(`PUT /api/household → ${res.status}`);
    return (await res.json()) as HouseholdProfile;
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
