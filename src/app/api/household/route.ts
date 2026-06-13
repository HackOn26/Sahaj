// GET  /api/household → { profile, pantry }  (constitution + pantry snapshot)
// PUT  /api/household → HouseholdProfile       (explicit user constitution edit)
//
// PUT is the ONLY path that mutates the household constitution (invariant #6);
// models and background jobs never call it.
import { HouseholdProfile } from '@/core/types';
import { getRepositories } from '@/infra/repositories';
import { jsonError, jsonOk, parseJsonBody, toErrorResponse } from '@/infra/http';
import { getSessionHouseholdId } from '@/lib/household-session';

export async function GET(): Promise<Response> {
  try {
    const householdId = await getSessionHouseholdId();
    const repos = await getRepositories();
    const profile = await repos.households.get(householdId);
    if (!profile) return jsonError(404, 'household not found');
    const [pantry, rules] = await Promise.all([
      repos.pantry.listByHousehold(householdId),
      repos.rules.listByHousehold(householdId),
    ]);
    return jsonOk({ profile, pantry, rules });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function PUT(req: Request): Promise<Response> {
  try {
    const profile = await parseJsonBody(req, HouseholdProfile);
    const repos = await getRepositories();
    const saved = await repos.households.put(profile);
    return jsonOk(saved);
  } catch (err) {
    return toErrorResponse(err);
  }
}
