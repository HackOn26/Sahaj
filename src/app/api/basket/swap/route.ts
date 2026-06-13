// POST /api/basket/swap {line_product_id, swap_product_id} → DraftBasket
import { z } from 'zod';
import { seedNow } from '@/core/time';
import { getRepositories } from '@/infra/repositories';
import { swapLine } from '@/infra/basket-service';
import { jsonOk, parseJsonBody, toErrorResponse } from '@/infra/http';
import { getSessionHouseholdId } from '@/lib/household-session';

const Body = z.object({ line_product_id: z.string(), swap_product_id: z.string() });

export async function POST(req: Request): Promise<Response> {
  try {
    const householdId = await getSessionHouseholdId();
    const { line_product_id, swap_product_id } = await parseJsonBody(req, Body);
    const repos = await getRepositories();
    const draft = await swapLine(repos, householdId, line_product_id, swap_product_id, seedNow());
    return jsonOk(draft);
  } catch (err) {
    return toErrorResponse(err);
  }
}
