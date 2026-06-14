// POST /api/recipe/preview { recipe_id, servings? } → DraftBasket (NOT persisted)
// Resolves a recipe's ingredients to products so the UI can list them for the
// user to pick from. `lines` = ingredients to buy, `have_already` = pantry hits.
import { z } from 'zod';
import { getSessionHouseholdId } from '@/lib/household-session';
import { seedNow } from '@/core/time';
import { getRepositories } from '@/infra/repositories';
import { previewRecipe } from '@/infra/recipe-service';
import { jsonOk, parseJsonBody, toErrorResponse } from '@/infra/http';

const Body = z.object({
  recipe_id: z.string().min(1),
  servings: z.number().int().positive().max(50).optional(),
});

export async function POST(req: Request): Promise<Response> {
  try {
    const { recipe_id, servings } = await parseJsonBody(req, Body);
    const householdId = await getSessionHouseholdId();
    const repos = await getRepositories();
    const draft = await previewRecipe(repos, householdId, recipe_id, seedNow(), servings);
    return jsonOk(draft);
  } catch (err) {
    return toErrorResponse(err);
  }
}
