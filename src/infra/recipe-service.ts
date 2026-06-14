// Recipe → cart. Turns a chosen recipe into a recipe_dynamic mission and runs
// the SAME deterministic solver the reel-extraction path uses: it resolves each
// ingredient to a real product and diffs against the pantry, so the draft holds
// exactly the ingredients you still need to buy. The resolved lines are MERGED
// into the household's active cart (the cart is global) — adding a recipe never
// wipes what's already there.
import type { DraftBasket, MissionSpec } from '@/core/types';
import type { Repositories } from '@/core/repos';
import { getRecipe } from '../../data/recipes';
import { HttpError } from './http';
import { solveMission } from './solver-service';
import { mergeIntoActiveDraft } from './basket-service';

export async function cookRecipe(
  repos: Repositories,
  householdId: string,
  recipeId: string,
  now: Date,
  servings?: number,
): Promise<DraftBasket> {
  const recipe = getRecipe(recipeId);
  if (!recipe) throw new HttpError(404, 'recipe not found');

  const profile = await repos.households.get(householdId);
  if (!profile) throw new HttpError(404, 'household not found');

  const mission: MissionSpec = {
    occasion: 'recipe_dynamic',
    constraints: { dietary: profile.diet },
    explicit_items: recipe.ingredients,
    exclusions_from_rules: [],
    source: 'in_app_text',
    servings: servings ?? recipe.serves,
  };

  const draft = await solveMission(repos, householdId, mission, now, {
    sourceTag: `for ${recipe.name}`,
  });
  // Add the recipe's ingredients to the existing cart rather than replacing it.
  return mergeIntoActiveDraft(repos, householdId, draft);
}
