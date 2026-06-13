// GET /api/household/stats — summary stats for the HouseholdHeader.
import { getRepositories } from '@/infra/repositories';
import { getSessionHouseholdId } from '@/lib/household-session';
import { jsonOk, toErrorResponse } from '@/infra/http';

export async function GET(): Promise<Response> {
    try {
        const householdId = await getSessionHouseholdId();
        const repos = await getRepositories();

        const [orders, rules, pantry, purchases] = await Promise.all([
            repos.orders.listByHousehold(householdId),
            repos.rules.listByHousehold(householdId),
            repos.pantry.listByHousehold(householdId),
            repos.purchases.listByHousehold(householdId),
        ]);

        const totalSpend = orders.reduce((sum, o) => sum + o.totals.payable, 0);

        // Most bought category from purchases
        const catCount = new Map<string, number>();
        for (const e of purchases) {
            catCount.set(e.category, (catCount.get(e.category) ?? 0) + 1);
        }
        let topCat = '';
        let topCount = 0;
        for (const [cat, count] of catCount) {
            if (count > topCount) { topCat = cat; topCount = count; }
        }

        return jsonOk({
            total_orders: orders.length,
            total_spend: Math.round(totalSpend),
            most_bought_category: topCat || null,
            feedback_rules: rules.length,
            pantry_items_tracked: pantry.length,
        });
    } catch (err) {
        return toErrorResponse(err);
    }
}
