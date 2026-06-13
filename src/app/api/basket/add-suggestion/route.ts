// POST /api/basket/add-suggestion - Add a restock suggestion to current basket
import { z } from 'zod';
import { seedNow } from '@/core/time';
import { getRepositories } from '@/infra/repositories';
import { solveMission } from '@/infra/solver-service';
import { jsonOk, parseJsonBody, toErrorResponse } from '@/infra/http';
import { getSessionHouseholdId } from '@/lib/household-session';

const AddSuggestionBody = z.object({
  product_id: z.string(),
});

export async function POST(req: Request): Promise<Response> {
  try {
    const householdId = await getSessionHouseholdId();
    const body = await parseJsonBody(req, AddSuggestionBody);
    const repos = await getRepositories();

    // Get current draft
    const draft = await repos.drafts.get(householdId);
    if (!draft) {
      return new Response(JSON.stringify({ error: 'No active basket' }), {
        status: 404,
        headers: { 'content-type': 'application/json' },
      });
    }

    // Add product to explicit items and re-solve
    const updatedMission = {
      ...draft.mission,
      explicit_items: [...(draft.mission.explicit_items || [])],
    };

    // Find product name to add as explicit item
    const product = (await repos.catalog.listAll()).find(p => p.product_id === body.product_id);
    if (!product) {
      return new Response(JSON.stringify({ error: 'Product not found' }), {
        status: 404,
        headers: { 'content-type': 'application/json' },
      });
    }

    // Add product as explicit item (use product name for matching)
    updatedMission.explicit_items.push(product.name);

    // Re-solve with added item
    const updatedDraft = await solveMission(
      repos,
      householdId,
      updatedMission,
      seedNow(),
      { explicitlyAddedIds: [body.product_id] },
    );

    await repos.drafts.put(updatedDraft);
    return jsonOk(updatedDraft);
  } catch (err) {
    return toErrorResponse(err);
  }
}
