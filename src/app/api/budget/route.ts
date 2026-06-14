// GET /api/budget → the active household's month-to-date budget pacing.
// Computed server-side so it uses the seed "now"; every figure is summed from
// real confirmed orders.
import { getSessionHouseholdId } from '@/lib/household-session';
import { seedNow } from '@/core/time';
import { budgetPace } from '@/core/budget-pace';
import { getRepositories } from '@/infra/repositories';
import { jsonError, jsonOk, toErrorResponse } from '@/infra/http';

export async function GET(): Promise<Response> {
  try {
    const householdId = await getSessionHouseholdId();
    const repos = await getRepositories();
    const [profile, orders] = await Promise.all([
      repos.households.get(householdId),
      repos.orders.listByHousehold(householdId),
    ]);
    if (!profile) return jsonError(404, 'household not found');
    return jsonOk(budgetPace(orders, profile.monthly_budget_hint, seedNow()));
  } catch (err) {
    return toErrorResponse(err);
  }
}
