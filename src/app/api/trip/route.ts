// GET /api/trip → TripForecastView
//
// #1 Trip-level prediction: the household's next worthwhile shop, predicted from
// purchase history alone. Read-only; no order is ever created here.
import { getSessionHouseholdId } from '@/lib/household-session';
import { seedNow } from '@/core/time';
import { getRepositories } from '@/infra/repositories';
import { getTripForecast } from '@/infra/trip-service';
import { jsonOk, toErrorResponse } from '@/infra/http';

export async function GET(): Promise<Response> {
  try {
    const householdId = await getSessionHouseholdId();
    const repos = await getRepositories();
    const forecast = await getTripForecast(repos, householdId, seedNow());
    return jsonOk(forecast);
  } catch (err) {
    return toErrorResponse(err);
  }
}
