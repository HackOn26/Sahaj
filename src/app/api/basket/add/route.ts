// POST /api/basket/add {product_id} → DraftBasket
//
// Adds a user-chosen item, enforcing the SAME constitution gates as the solver
// (allergy / diet / brand lock / stock / freshness). An allergen-conflicting
// item is refused with a clear, visible message — the guardrail you can see.
import { z } from 'zod';
import { DEFAULT_HOUSEHOLD_ID } from '@/core/constants';
import { seedNow } from '@/core/time';
import { getRepositories } from '@/infra/repositories';
import { addLine } from '@/infra/basket-service';
import { jsonOk, parseJsonBody, toErrorResponse } from '@/infra/http';

const Body = z.object({ product_id: z.string() });

export async function POST(req: Request): Promise<Response> {
  try {
    const { product_id } = await parseJsonBody(req, Body);
    const repos = await getRepositories();
    const draft = await addLine(repos, DEFAULT_HOUSEHOLD_ID, product_id, seedNow());
    return jsonOk(draft);
  } catch (err) {
    return toErrorResponse(err);
  }
}
