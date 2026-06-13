// Household session resolution via cookie.
// Server-side: reads the sahaj_household_id cookie from a NextRequest.
// Falls back to DEFAULT_HOUSEHOLD_ID so existing mock mode still works.
import { cookies } from 'next/headers';
import { DEFAULT_HOUSEHOLD_ID } from '@/core/constants';

export const HOUSEHOLD_COOKIE = 'sahaj_household_id';

/** Read the household ID from the request cookie, or fall back to the default. */
export async function getSessionHouseholdId(): Promise<string> {
    try {
        const cookieStore = await cookies();
        const val = cookieStore.get(HOUSEHOLD_COOKIE)?.value;
        if (val && val.trim()) return val.trim();
    } catch {
        // cookies() may throw outside a request context (e.g. tests)
    }
    return DEFAULT_HOUSEHOLD_ID;
}
