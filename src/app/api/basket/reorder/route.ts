// POST /api/basket/reorder {order_id} → DraftBasket
//
// Rebuilds a draft from a past order's lines (re-validated against the current
// constitution). Deterministic; never auto-confirms — the user still reviews
// and taps Confirm.
import { z } from 'zod';
import { seedNow } from '@/core/time';
import { getRepositories } from '@/infra/repositories';
import { reorderFromOrder } from '@/infra/basket-service';
import { jsonOk, parseJsonBody, toErrorResponse } from '@/infra/http';
import { getSessionHouseholdId } from '@/lib/household-session';

const Body = z.object({ order_id: z.string() });

export async function POST(req: Request): Promise<Response> {
  try {
    const householdId = await getSessionHouseholdId();
    const { order_id } = await parseJsonBody(req, Body);
    const repos = await getRepositories();
    const draft = await reorderFromOrder(repos, householdId, order_id, seedNow());
    return jsonOk(draft);
  } catch (err) {
    return toErrorResponse(err);
  }
}
