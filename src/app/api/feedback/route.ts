// POST /api/feedback {text} → FeedbackRule[]  (ParseFailed → 422)
//
// The LLM extracts intent only; the deterministic resolver maps it to SKUs
// (invariant #2). An avoid rule drops that brand from the next digest/solve.
import { z } from 'zod';
import { isParseFailed } from '@/core/types';
import { seedNow } from '@/core/time';
import { getRepositories } from '@/infra/repositories';
import { getLlmClient } from '@/infra/llm';
import { applyFeedback } from '@/infra/feedback-service';
import { jsonOk, parseJsonBody, toErrorResponse } from '@/infra/http';
import { getSessionHouseholdId } from '@/lib/household-session';

const Body = z.object({ text: z.string().min(1) });

export async function POST(req: Request): Promise<Response> {
  try {
    const householdId = await getSessionHouseholdId();
    const { text } = await parseJsonBody(req, Body);
    const repos = await getRepositories();
    const result = await applyFeedback(repos, getLlmClient(), householdId, text, seedNow());
    if (isParseFailed(result)) return jsonOk(result, 422);
    return jsonOk(result, 201);
  } catch (err) {
    return toErrorResponse(err);
  }
}
