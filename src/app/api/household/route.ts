// GET  /api/household → { profile, pantry }  (constitution + pantry snapshot)
// PUT  /api/household → HouseholdProfile       (explicit user constitution edit)
//
// PUT is the ONLY path that mutates the household constitution (invariant #6);
// models and background jobs never call it.
import { DEFAULT_HOUSEHOLD_ID } from '@/core/constants';
import { HouseholdProfile } from '@/core/types';
import { getRepositories } from '@/infra/repositories';
import { jsonError, jsonOk, parseJsonBody, toErrorResponse } from '@/infra/http';

export async function GET(): Promise<Response> {
  try {
    const repos = await getRepositories();
    const profile = await repos.households.get(DEFAULT_HOUSEHOLD_ID);
    if (!profile) return jsonError(404, 'household not found');
    const [pantry, rules] = await Promise.all([
      repos.pantry.listByHousehold(DEFAULT_HOUSEHOLD_ID),
      repos.rules.listByHousehold(DEFAULT_HOUSEHOLD_ID),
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
