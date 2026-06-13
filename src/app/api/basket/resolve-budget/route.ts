// POST /api/basket/resolve-budget {budget_inr} → DraftBasket
//
// Re-solves the current draft's mission with a new budget cap, using the SAME
// deterministic solver (the budget slider). No new selection logic.
import { z } from 'zod';
import { DEFAULT_HOUSEHOLD_ID } from '@/core/constants';
import { seedNow } from '@/core/time';
import { getRepositories } from '@/infra/repositories';
import { resolveBudget } from '@/infra/basket-service';
import { jsonOk, parseJsonBody, toErrorResponse } from '@/infra/http';

const Body = z.object({ budget_inr: z.number().min(100).max(100000) });

export async function POST(req: Request): Promise<Response> {
  try {
    const { budget_inr } = await parseJsonBody(req, Body);
    const repos = await getRepositories();
    const draft = await resolveBudget(repos, DEFAULT_HOUSEHOLD_ID, budget_inr, seedNow());
    return jsonOk(draft);
  } catch (err) {
    return toErrorResponse(err);
  }
}
