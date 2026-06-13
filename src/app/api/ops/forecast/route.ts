// GET /api/ops/forecast?pincode=560034 → OpsForecast   [MOCK aggregation]
import { getRepositories } from '@/infra/repositories';
import { forecastForPincode } from '@/infra/ops-service';
import { jsonOk, toErrorResponse } from '@/infra/http';

export async function GET(req: Request): Promise<Response> {
  try {
    const url = new URL(req.url);
    const pincode = url.searchParams.get('pincode') ?? '560034';
    const repos = await getRepositories();
    const forecast = await forecastForPincode(repos, pincode);
    return jsonOk(forecast);
  } catch (err) {
    return toErrorResponse(err);
  }
}
