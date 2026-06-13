// POST /api/adapters/whatsapp {group_msg} → DraftBasket | ParseFailed   [SIMULATED]
//
// There is NO real WhatsApp/Meta integration. This is a local webhook the Ghar
// test-harness page posts to. A message like "doodh khatam" parses to a restock
// mission tagged "from Ghar group".
import { z } from 'zod';
import { isParseFailed } from '@/core/types';
import { seedNow } from '@/core/time';
import { getRepositories } from '@/infra/repositories';
import { getLlmClient } from '@/infra/llm';
import { handleIntent } from '@/infra/intent-service';
import { jsonOk, parseJsonBody, toErrorResponse } from '@/infra/http';
import { getSessionHouseholdId } from '@/lib/household-session';

const Body = z.object({ group_msg: z.string().min(1) });

export async function POST(req: Request): Promise<Response> {
  try {
    const householdId = await getSessionHouseholdId();
    const { group_msg } = await parseJsonBody(req, Body);
    const repos = await getRepositories();
    const result = await handleIntent(
      repos,
      getLlmClient(),
      householdId,
      { text: group_msg, source: 'whatsapp' },
      seedNow(),
    );
    if (isParseFailed(result)) return jsonOk(result, 422);
    return jsonOk(result);
  } catch (err) {
    return toErrorResponse(err);
  }
}
