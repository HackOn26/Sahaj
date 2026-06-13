// POST /api/household/switch  { household_id }  → { active }
//
// Sets the sahaj_household_id cookie so subsequent requests resolve to the
// chosen household. No-auth persona switcher only (see /api/household/list).
// Rejects ids that don't exist so a stray cookie can't 404 every later call.
import { z } from 'zod';
import { getRepositories } from '@/infra/repositories';
import { HOUSEHOLD_COOKIE } from '@/lib/household-session';
import { jsonError, jsonOk, parseJsonBody, toErrorResponse } from '@/infra/http';

const SwitchBody = z.object({ household_id: z.string().min(1) });

export async function POST(req: Request): Promise<Response> {
  try {
    const { household_id } = await parseJsonBody(req, SwitchBody);
    const repos = await getRepositories();
    const profile = await repos.households.get(household_id);
    if (!profile) return jsonError(404, 'household not found');

    const res = jsonOk({ active: household_id });
    res.cookies.set(HOUSEHOLD_COOKIE, household_id, {
      path: '/',
      httpOnly: false, // read client-side only for display; not a security boundary
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 30, // 30 days
    });
    return res;
  } catch (err) {
    return toErrorResponse(err);
  }
}
