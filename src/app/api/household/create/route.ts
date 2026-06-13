// POST /api/household/create — onboarding endpoint.
// Creates a new HouseholdProfile, sets a session cookie, applies cohort priors.
import { z } from 'zod';
import { cookies } from 'next/headers';
import { randomUUID } from 'node:crypto';
import { Diet, type HouseholdProfile } from '@/core/types';
import { getRepositories } from '@/infra/repositories';
import { jsonOk, parseJsonBody, toErrorResponse } from '@/infra/http';
import { HOUSEHOLD_COOKIE } from '@/lib/household-session';
import { recomputePantry } from '@/infra/pantry-service';
import { seedNow } from '@/core/time';

const Body = z.object({
  name: z.string().min(1),
  member_count: z.number().min(1).max(10),
  diet: z.array(Diet),
  allergies: z.array(z.string()),
});

export async function POST(req: Request): Promise<Response> {
  try {
    const body = await parseJsonBody(req, Body);
    const repos = await getRepositories();

    const householdId = `home_${randomUUID().slice(0, 8)}`;
    const members = Array.from({ length: body.member_count }, (_, i) => ({
      user_id: `member_${i + 1}`,
      name: `Member ${i + 1}`,
    }));

    const profile: HouseholdProfile = {
      household_id: householdId,
      name: body.name,
      members,
      diet: body.diet,
      allergies: body.allergies,
      brand_locks: {},
      substitution_policy: 'ask_before_substitute',
      monthly_budget_hint: 6000,
      category_criticality: {
        milk: 'high',
        atta: 'high',
        rice: 'medium',
        oil: 'medium',
        bread: 'medium',
        detergent: 'medium',
      },
      autopilot: {
        milk: 'prefill',
        atta: 'prefill',
        bread: 'prefill',
        detergent: 'prefill',
        rice: 'prefill',
        coffee: 'suggest',
      },
      society_mode: false,
    };

    await repos.households.put(profile);
    // Initialise an empty pantry — the pantry-scan wizard upserts real states next.
    await recomputePantry(repos, householdId, seedNow());

    // Set httpOnly session cookie (30 days).
    const cookieStore = await cookies();
    cookieStore.set(HOUSEHOLD_COOKIE, householdId, {
      httpOnly: true,
      maxAge: 60 * 60 * 24 * 30,
      path: '/',
      sameSite: 'lax',
    });

    return jsonOk({ household_id: householdId, profile });
  } catch (err) {
    return toErrorResponse(err);
  }
}
