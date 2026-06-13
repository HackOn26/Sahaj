// GET /api/household/list → { households: HouseholdSummary[], active }
//
// Backs the no-auth persona switcher. Returns a lightweight summary per seeded
// household plus which one the cookie currently points at. This is NOT auth —
// it just lets a demo viewer step through different households to see how the
// same engine personalises differently for each.
import { getRepositories } from '@/infra/repositories';
import { getSessionHouseholdId } from '@/lib/household-session';
import { jsonOk, toErrorResponse } from '@/infra/http';

export interface HouseholdSummary {
  household_id: string;
  label: string;
  members: number;
  diet: string[];
  monthly_budget_hint: number;
  society_mode: boolean;
}

function labelFor(id: string, name?: string): string {
  if (name && name.trim()) return name.trim();
  return id; // fallback — every seeded household has a name
}

export async function GET(): Promise<Response> {
  try {
    const [repos, active] = await Promise.all([
      getRepositories(),
      getSessionHouseholdId(),
    ]);
    const profiles = await repos.households.listAll();
    const households: HouseholdSummary[] = profiles.map((p) => ({
      household_id: p.household_id,
      label: labelFor(p.household_id, p.name),
      members: p.members.length,
      diet: p.diet,
      monthly_budget_hint: p.monthly_budget_hint,
      society_mode: p.society_mode,
    }));
    return jsonOk({ households, active });
  } catch (err) {
    return toErrorResponse(err);
  }
}
