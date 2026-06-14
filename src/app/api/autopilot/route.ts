// GET /api/autopilot → per-category earned-trust assessment + recommended
// ladder moves for the active household. Read-only; recommends, never applies.
import { getSessionHouseholdId } from '@/lib/household-session';
import { getRepositories } from '@/infra/repositories';
import { getEarnedAutopilot } from '@/infra/autopilot-service';
import { jsonOk, toErrorResponse } from '@/infra/http';

export async function GET(): Promise<Response> {
  try {
    const householdId = await getSessionHouseholdId();
    const repos = await getRepositories();
    const result = await getEarnedAutopilot(repos, householdId);
    return jsonOk(result);
  } catch (err) {
    return toErrorResponse(err);
  }
}
