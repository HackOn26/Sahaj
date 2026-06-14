// POST /api/autopilot/graduate { category, level } → applies one autopilot
// ladder move to the household constitution. This is an EXPLICIT user edit
// (invariant #6): the only autopilot writes happen here and via PUT /api/household.
import { z } from 'zod';
import { getSessionHouseholdId } from '@/lib/household-session';
import { getRepositories } from '@/infra/repositories';
import { applyGraduation } from '@/infra/autopilot-service';
import { jsonOk, parseJsonBody, toErrorResponse } from '@/infra/http';

const Body = z.object({
  category: z.string().min(1),
  level: z.enum(['off', 'suggest', 'prefill']),
});

export async function POST(req: Request): Promise<Response> {
  try {
    const { category, level } = await parseJsonBody(req, Body);
    const householdId = await getSessionHouseholdId();
    const repos = await getRepositories();
    const result = await applyGraduation(repos, householdId, category, level);
    return jsonOk(result);
  } catch (err) {
    return toErrorResponse(err);
  }
}
