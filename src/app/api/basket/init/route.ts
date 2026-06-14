// POST /api/basket/init → DraftBasket
// Creates an empty basket for the household if none exists
import { seedNow } from '@/core/time';
import { getRepositories } from '@/infra/repositories';
import { jsonOk, toErrorResponse } from '@/infra/http';
import { getSessionHouseholdId } from '@/lib/household-session';
import type { DraftBasket } from '@/core/types';

export async function POST(_req: Request): Promise<Response> {
  try {
    const householdId = await getSessionHouseholdId();
    const repos = await getRepositories();
    
    // Check if basket already exists
    const existing = await repos.drafts.get(householdId);
    if (existing && existing.lines.length > 0) {
      return jsonOk(existing);
    }
    
    // Create empty basket
    const profile = await repos.households.get(householdId);
    if (!profile) {
      return toErrorResponse(new Error('Household not found'));
    }
    
    const now = seedNow();
    const emptyBasket: DraftBasket = {
      household_id: householdId,
      mission: {
        occasion: 'browse',
        constraints: { dietary: profile.diet, budget_inr: profile.monthly_budget_hint },
        explicit_items: [],
        exclusions_from_rules: [],
        source: 'in_app_text',
      },
      lines: [],
      have_already: [],
      completeness_pct: 0,
      totals: {
        items: 0,
        delivery_fee: 0,
        handling_fee: 0,
        platform_fee: 0,
        payable: 0,
      },
      created_at: now.toISOString(),
    };
    
    await repos.drafts.put(emptyBasket);
    return jsonOk(emptyBasket);
  } catch (err) {
    return toErrorResponse(err);
  }
}
