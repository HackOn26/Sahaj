// GET /api/intelligence → IntelligenceReport for the session household.
// Runs the five shopping-intelligence algorithms (reorder-point, pack-right,
// elasticity, cohort recommender, anomaly) — read-only.
import { getSessionHouseholdId } from '@/lib/household-session';
import { seedNow } from '@/core/time';
import { getRepositories } from '@/infra/repositories';
import { getIntelligence } from '@/infra/intelligence-service';
import { jsonOk, toErrorResponse } from '@/infra/http';

export async function GET(): Promise<Response> {
  try {
    const householdId = await getSessionHouseholdId();
    const repos = await getRepositories();
    const report = await getIntelligence(repos, householdId, seedNow());
    return jsonOk(report);
  } catch (err) {
    return toErrorResponse(err);
  }
}
