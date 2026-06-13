// GET /api/orders → Order[]  (read-only; aids the demo + smoke verification)
import { DEFAULT_HOUSEHOLD_ID } from '@/core/constants';
import { getRepositories } from '@/infra/repositories';
import { jsonOk, toErrorResponse } from '@/infra/http';

export async function GET(): Promise<Response> {
  try {
    const repos = await getRepositories();
    const orders = await repos.orders.listByHousehold(DEFAULT_HOUSEHOLD_ID);
    return jsonOk(orders);
  } catch (err) {
    return toErrorResponse(err);
  }
}
