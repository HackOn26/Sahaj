// POST /api/basket/remove {product_id} → DraftBasket  (emits a skip on digest lines)
import { z } from 'zod';
import { seedNow } from '@/core/time';
import { getRepositories } from '@/infra/repositories';
import { removeLine } from '@/infra/basket-service';
import { jsonOk, parseJsonBody, toErrorResponse } from '@/infra/http';
import { getSessionHouseholdId } from '@/lib/household-session';

const Body = z.object({ product_id: z.string() });

export async function POST(req: Request): Promise<Response> {
  try {
    const householdId = await getSessionHouseholdId();
    const { product_id } = await parseJsonBody(req, Body);
    const repos = await getRepositories();
    const draft = await removeLine(repos, householdId, product_id, seedNow());
    return jsonOk(draft);
  } catch (err) {
    return toErrorResponse(err);
  }
}
