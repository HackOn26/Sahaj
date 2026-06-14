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

async function resolveRecipe(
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

  return solveMission(repos, householdId, mission, now, { sourceTag: `for ${recipe.name}` });
}

/**
 * Resolve a recipe to products WITHOUT touching the cart — the UI lists the
 * ingredients (and what the pantry already has via `have_already`) so the user
 * can pick what to add.
 */
export async function previewRecipe(
  repos: Repositories,
  householdId: string,
  recipeId: string,
  now: Date,
  servings?: number,
): Promise<DraftBasket> {
  return resolveRecipe(repos, householdId, recipeId, now, servings);
}

/** Add the user-selected ingredients (by product_id) to the active cart. */
export async function addRecipeSelection(
  repos: Repositories,
  householdId: string,
  recipeId: string,
  productIds: string[],
  now: Date,
  servings?: number,
): Promise<DraftBasket> {
  const full = await resolveRecipe(repos, householdId, recipeId, now, servings);
  const wanted = new Set(productIds);
  const selectedLines = full.lines.filter((l) => wanted.has(l.product_id));
  if (selectedLines.length === 0) throw new HttpError(400, 'no ingredients selected');
  // mergeIntoActiveDraft recomputes totals and appends to the existing cart.
  return mergeIntoActiveDraft(repos, householdId, { ...full, lines: selectedLines });
}

/** Add ALL of a recipe's missing ingredients to the active cart (quick action). */
export async function cookRecipe(
  repos: Repositories,
  householdId: string,
  recipeId: string,
  now: Date,
  servings?: number,
): Promise<DraftBasket> {
  const draft = await resolveRecipe(repos, householdId, recipeId, now, servings);
  return mergeIntoActiveDraft(repos, householdId, draft);
}
