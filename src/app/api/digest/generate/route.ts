// POST /api/digest/generate {} → DraftBasket  (demo trigger for the scheduled job)
import { DEFAULT_HOUSEHOLD_ID } from '@/core/constants';
import { seedNow } from '@/core/time';
import { getRepositories } from '@/infra/repositories';
import { generateDigest } from '@/infra/digest-service';
import { jsonOk, toErrorResponse } from '@/infra/http';

export async function POST(): Promise<Response> {
  try {
    const repos = await getRepositories();
    const draft = await generateDigest(repos, DEFAULT_HOUSEHOLD_ID, seedNow());
    return jsonOk(draft);
  } catch (err) {
    return toErrorResponse(err);
  }
}
