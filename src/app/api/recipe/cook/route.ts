// POST /api/recipe/cook { recipe_id, servings? } → DraftBasket
// Builds the basket of ingredients for a recipe (minus what's in the pantry)
// and saves it as the active draft, ready to review + confirm.
import { z } from 'zod';
import { getSessionHouseholdId } from '@/lib/household-session';
import { seedNow } from '@/core/time';
import { getRepositories } from '@/infra/repositories';
import { cookRecipe } from '@/infra/recipe-service';
import { recordInteraction } from '@/infra/signals-service';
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
    const draft = await cookRecipe(repos, householdId, recipe_id, seedNow(), servings);
    // Mission signal: cooking a specific recipe is goal-directed shopping.
    await recordInteraction(repos, householdId, { kind: 'add', source: 'recipe' }, seedNow());
    return jsonOk(draft);
  } catch (err) {
    return toErrorResponse(err);
  }
}
