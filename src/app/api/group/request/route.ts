// POST /api/group/request - Add request from family member to group basket
import { z } from 'zod';
import { isParseFailed } from '@/core/types';
import { seedNow } from '@/core/time';
import { getRepositories } from '@/infra/repositories';
import { getLlmClient } from '@/infra/llm';
import { handleIntent } from '@/infra/intent-service';
import { jsonOk, parseJsonBody, toErrorResponse } from '@/infra/http';
import { getSessionHouseholdId } from '@/lib/household-session';

const Body = z.object({
  user_id: z.string(),
  text: z.string().min(1),
  household_id: z.string().optional(),
});

export async function POST(req: Request): Promise<Response> {
  try {
    const { user_id, text, household_id: bodyHouseholdId } = await parseJsonBody(req, Body);
    const household_id = bodyHouseholdId ?? await getSessionHouseholdId();
    const repos = await getRepositories();
    const llm = getLlmClient();
    
    // Get household to verify user is a member
    const profile = await repos.households.get(household_id);
    if (!profile) {
      return new Response(JSON.stringify({ error: 'Household not found' }), {
        status: 404,
        headers: { 'content-type': 'application/json' },
      });
    }
    
    const member = profile.members.find((m) => m.user_id === user_id);
    if (!member) {
      return new Response(JSON.stringify({ error: 'User not a member of household' }), {
        status: 403,
        headers: { 'content-type': 'application/json' },
      });
    }
    
    // Parse intent with user context
    const result = await handleIntent(
      repos,
      llm,
      household_id,
      { text, source: 'whatsapp' },
      seedNow(),
      { userId: user_id },
    );
    
    if (isParseFailed(result)) {
      return jsonOk(result, 422);
    }
    
    // Return basket with attribution
    return jsonOk({
      ...result,
      requested_by: {
        user_id: member.user_id,
        name: member.name,
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
