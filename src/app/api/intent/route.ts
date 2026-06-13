// POST /api/intent {text?, image_b64?, source, servings?} → DraftBasket | ParseFailed
// ParseFailed is returned with HTTP 422 so the UI renders a clarify chip.
import { z } from 'zod';
import { IntentSource, isParseFailed } from '@/core/types';
import { seedNow } from '@/core/time';
import { getRepositories } from '@/infra/repositories';
import { getLlmClient } from '@/infra/llm';
import { handleIntent } from '@/infra/intent-service';
import { jsonOk, parseJsonBody, toErrorResponse } from '@/infra/http';
import { getSessionHouseholdId } from '@/lib/household-session';

const IntentBody = z.object({
  text: z.string().optional(),
  image_b64: z.string().optional(),
  source: IntentSource,
  servings: z.number().optional(),
});

export async function POST(req: Request): Promise<Response> {
  try {
    const householdId = await getSessionHouseholdId();
    const body = await parseJsonBody(req, IntentBody);
    const repos = await getRepositories();
    const result = await handleIntent(
      repos,
      getLlmClient(),
      householdId,
      body,
      seedNow(),
    );
    if (isParseFailed(result)) return jsonOk(result, 422);
    return jsonOk(result);
  } catch (err) {
    return toErrorResponse(err);
  }
}
