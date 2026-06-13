// GET /api/orders → Order[]  (read-only; aids the demo + smoke verification)
import { getRepositories } from '@/infra/repositories';
import { jsonOk, toErrorResponse } from '@/infra/http';
import { getSessionHouseholdId } from '@/lib/household-session';

export async function GET(): Promise<Response> {
  try {
    const householdId = await getSessionHouseholdId();
    const repos = await getRepositories();
    const orders = await repos.orders.listByHousehold(householdId);
    return jsonOk(orders);
  } catch (err) {
    return toErrorResponse(err);
  }
}
