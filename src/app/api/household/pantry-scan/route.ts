// POST /api/household/pantry-scan — upsert pantry states from the onboarding wizard.
import { z } from 'zod';
import { getRepositories } from '@/infra/repositories';
import { getSessionHouseholdId } from '@/lib/household-session';
import { jsonOk, parseJsonBody, toErrorResponse } from '@/infra/http';
import { seedNow } from '@/core/time';

const ScanEntry = z.object({
  sku: z.string(),
  state: z.enum(['plenty', 'low', 'none']),
});

const Body = z.object({
  entries: z.array(ScanEntry),
});

export async function POST(req: Request): Promise<Response> {
  try {
    const { entries } = await parseJsonBody(req, Body);
    const householdId = await getSessionHouseholdId();
    const repos = await getRepositories();
    const now = seedNow();

    for (const entry of entries) {
      if (entry.state === 'none') {
        // Don't-use: zero stock, zero rate, no stockout signal.
        await repos.pantry.upsert({
          household_id: householdId,
          sku: entry.sku,
          est_stock_units: 0,
          consumption_rate_per_day: 0,
          rate_confidence: 0,
          last_observed: now.toISOString(),
          p_stockout_next_cycle: 0,
        });
      } else {
        await repos.pantry.upsert({
          household_id: householdId,
          sku: entry.sku,
          est_stock_units: entry.state === 'plenty' ? 2.0 : 0.3,
          consumption_rate_per_day: 0.3,
          rate_confidence: 0.4,
          last_observed: now.toISOString(),
          p_stockout_next_cycle: entry.state === 'plenty' ? 0.1 : 0.75,
        });
      }
    }

    return jsonOk({ ok: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
