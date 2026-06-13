// GET /api/basket/suggestions → { suggestions: SuggestionLine[] }
//
// The "don't forget" strip: items this household usually buys with what's
// already in the draft. Read-only; one-tap add goes through /api/basket/add.
import { getSessionHouseholdId } from '@/lib/household-session';
import { getRepositories } from '@/infra/repositories';
import { getCoPurchaseSuggestions } from '@/infra/suggestions-service';
import { jsonOk, toErrorResponse } from '@/infra/http';

export async function GET(): Promise<Response> {
  try {
    const householdId = await getSessionHouseholdId();
    const repos = await getRepositories();
    const suggestions = await getCoPurchaseSuggestions(repos, householdId, 3);
    return jsonOk({ suggestions });
  } catch (err) {
    return toErrorResponse(err);
  }
}
