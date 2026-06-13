// POST /api/basket/remove {product_id} → DraftBasket  (emits a skip on digest lines)
import { z } from 'zod';
import { DEFAULT_HOUSEHOLD_ID } from '@/core/constants';
import { seedNow } from '@/core/time';
import { getRepositories } from '@/infra/repositories';
import { removeLine } from '@/infra/basket-service';
import { jsonOk, parseJsonBody, toErrorResponse } from '@/infra/http';

const Body = z.object({ product_id: z.string() });

export async function POST(req: Request): Promise<Response> {
  try {
    const { product_id } = await parseJsonBody(req, Body);
    const repos = await getRepositories();
    const draft = await removeLine(repos, DEFAULT_HOUSEHOLD_ID, product_id, seedNow());
    return jsonOk(draft);
  } catch (err) {
    return toErrorResponse(err);
  }
}
