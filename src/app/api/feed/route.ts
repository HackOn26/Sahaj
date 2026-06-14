// GET /api/feed → the active household's personalised Browse feed (shelves of
// running-low, regulars, co-purchase, cohort and discover items).
import { getSessionHouseholdId } from '@/lib/household-session';
import { seedNow } from '@/core/time';
import { getRepositories } from '@/infra/repositories';
import { getFeed } from '@/infra/feed-service';
import { jsonOk, toErrorResponse } from '@/infra/http';

export async function GET(): Promise<Response> {
  try {
    const householdId = await getSessionHouseholdId();
    const repos = await getRepositories();
    const feed = await getFeed(repos, householdId, seedNow());
    return jsonOk(feed);
  } catch (err) {
    return toErrorResponse(err);
  }
}
