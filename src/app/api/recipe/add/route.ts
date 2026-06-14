// POST /api/recipe/add { recipe_id, product_ids, servings? } → DraftBasket
// Adds the user-selected recipe ingredients to the active cart (merged, deduped).
import { z } from 'zod';
import { getSessionHouseholdId } from '@/lib/household-session';
import { seedNow } from '@/core/time';
import { getRepositories } from '@/infra/repositories';
import { addRecipeSelection } from '@/infra/recipe-service';
import { recordInteraction } from '@/infra/signals-service';
import { jsonOk, parseJsonBody, toErrorResponse } from '@/infra/http';

const Body = z.object({
  recipe_id: z.string().min(1),
  product_ids: z.array(z.string().min(1)).min(1).max(50),
  servings: z.number().int().positive().max(50).optional(),
});

export async function POST(req: Request): Promise<Response> {
  try {
    const { recipe_id, product_ids, servings } = await parseJsonBody(req, Body);
    const householdId = await getSessionHouseholdId();
    const repos = await getRepositories();
    const draft = await addRecipeSelection(repos, householdId, recipe_id, product_ids, seedNow(), servings);
    // Mission signal: picking recipe ingredients is goal-directed shopping.
    await recordInteraction(repos, householdId, { kind: 'add', source: 'recipe' }, seedNow());
    return jsonOk(draft);
  } catch (err) {
    return toErrorResponse(err);
  }
}
