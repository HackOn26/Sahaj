// GET /api/digest → DraftBasket | null  (the current draft for the household)
import { DEFAULT_HOUSEHOLD_ID } from '@/core/constants';
import { getRepositories } from '@/infra/repositories';
import { jsonOk, toErrorResponse } from '@/infra/http';

export async function GET(): Promise<Response> {
  try {
    const repos = await getRepositories();
    const draft = await repos.drafts.get(DEFAULT_HOUSEHOLD_ID);
    return jsonOk(draft);
  } catch (err) {
    return toErrorResponse(err);
  }
}
