// GET /api/digest → DraftBasket | null  (the current draft for the household)
import { getRepositories } from '@/infra/repositories';
import { jsonOk, toErrorResponse } from '@/infra/http';
import { getSessionHouseholdId } from '@/lib/household-session';

export async function GET(): Promise<Response> {
  try {
    const householdId = await getSessionHouseholdId();
    const repos = await getRepositories();
    const draft = await repos.drafts.get(householdId);
    return jsonOk(draft);
  } catch (err) {
    return toErrorResponse(err);
  }
}
