// POST /api/digest/generate {} → DraftBasket  (demo trigger for the scheduled job)
import { seedNow } from '@/core/time';
import { getRepositories } from '@/infra/repositories';
import { generateDigest } from '@/infra/digest-service';
import { jsonOk, toErrorResponse } from '@/infra/http';
import { getSessionHouseholdId } from '@/lib/household-session';

export async function POST(): Promise<Response> {
  try {
    const householdId = await getSessionHouseholdId();
    const repos = await getRepositories();
    const draft = await generateDigest(repos, householdId, seedNow());
    return jsonOk(draft);
  } catch (err) {
    return toErrorResponse(err);
  }
}
