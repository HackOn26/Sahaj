// GET /api/recipes → the recipe catalogue (id, name, cuisine, serves,
// ingredients, hero). Static data; the UI searches it client-side.
import { jsonOk, toErrorResponse } from '@/infra/http';
import { RECIPES } from '../../../../data/recipes';

export async function GET(): Promise<Response> {
  try {
    return jsonOk({ recipes: RECIPES });
  } catch (err) {
    return toErrorResponse(err);
  }
}
