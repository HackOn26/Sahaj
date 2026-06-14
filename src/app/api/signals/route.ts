// GET /api/signals → the active household's behavioural "understanding" — the
// materialised signals (life-stage, diet drift, money posture, decision style,
// stress-buy, …). Read-optimised: served from the per-household cache, recomputed
// only after a new interaction invalidates it.
import { getSessionHouseholdId } from '@/lib/household-session';
import { seedNow } from '@/core/time';
import { getRepositories } from '@/infra/repositories';
import { getSignals } from '@/infra/signals-service';
import { jsonOk, toErrorResponse } from '@/infra/http';

export async function GET(): Promise<Response> {
  try {
    const householdId = await getSessionHouseholdId();
    const repos = await getRepositories();
    const signals = await getSignals(repos, householdId, seedNow());
    return jsonOk(signals);
  } catch (err) {
    return toErrorResponse(err);
  }
}
