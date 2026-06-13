// POST /api/basket/confirm {confirm: true} → Order
//
// THE ONLY path that creates an order, and only with an explicit {confirm:true}
// body (invariant #1, never auto-charge). Any other body fails zod validation
// (422) and creates nothing.
import { z } from 'zod';
import { seedNow } from '@/core/time';
import { getRepositories } from '@/infra/repositories';
import { confirmDraft } from '@/infra/basket-service';
import { jsonOk, parseJsonBody, toErrorResponse } from '@/infra/http';
import { getSessionHouseholdId } from '@/lib/household-session';

const Body = z.object({ confirm: z.literal(true) });

export async function POST(req: Request): Promise<Response> {
  try {
    const householdId = await getSessionHouseholdId();
    await parseJsonBody(req, Body);
    const repos = await getRepositories();
    const order = await confirmDraft(repos, householdId, seedNow());
    return jsonOk(order, 201);
  } catch (err) {
    return toErrorResponse(err);
  }
}
