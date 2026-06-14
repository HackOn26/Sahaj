// POST /api/interaction { kind, product_id?, category?, source? }
// Records an in-app reaction (e.g. a browse "view" or a feed "add" tagged with
// its source) so the household's behavioural signals update as the user acts.
// Basket add/remove/confirm already record themselves; this is for the rest.
import { z } from 'zod';
import { getSessionHouseholdId } from '@/lib/household-session';
import { seedNow } from '@/core/time';
import { InteractionKind } from '@/core/types';
import { getRepositories } from '@/infra/repositories';
import { recordInteraction } from '@/infra/signals-service';
import { jsonOk, parseJsonBody, toErrorResponse } from '@/infra/http';

const Body = z.object({
  kind: InteractionKind,
  product_id: z.string().optional(),
  category: z.string().optional(),
  source: z.string().optional(),
});

export async function POST(req: Request): Promise<Response> {
  try {
    const body = await parseJsonBody(req, Body);
    const householdId = await getSessionHouseholdId();
    const repos = await getRepositories();
    await recordInteraction(repos, householdId, body, seedNow());
    return jsonOk({ ok: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
