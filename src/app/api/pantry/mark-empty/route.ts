// POST /api/pantry/mark-empty {product_id} — user signals that a product is finished.
import { z } from 'zod';
import { getRepositories } from '@/infra/repositories';
import { getSessionHouseholdId } from '@/lib/household-session';
import { jsonOk, parseJsonBody, toErrorResponse } from '@/infra/http';
import { seedNow } from '@/core/time';

const Body = z.object({ product_id: z.string().min(1) });

export async function POST(req: Request): Promise<Response> {
    try {
        const { product_id } = await parseJsonBody(req, Body);
        const householdId = await getSessionHouseholdId();
        const repos = await getRepositories();
        const now = seedNow();

        await repos.pantry.upsert({
            household_id: householdId,
            sku: product_id,
            est_stock_units: 0,
            consumption_rate_per_day: 0.3, // keep existing rate estimate
            rate_confidence: 0.5,
            last_observed: now.toISOString(),
            p_stockout_next_cycle: 0.95,
        });

        return jsonOk({ ok: true });
    } catch (err) {
        return toErrorResponse(err);
    }
}
