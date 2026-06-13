// P10 — digest reminder preferences, stored client-side in localStorage. This
// simulates the EventBridge cron trigger in a demo-friendly way (no backend
// scheduling). Uses the real wall clock.
export type ReminderSlot = 'morning' | 'afternoon' | 'evening' | 'night';

export interface DigestReminder {
  slot: ReminderSlot;
  enabled: boolean;
}

export const REMINDER_HOURS: Record<ReminderSlot, number> = {
  morning: 8,
  afternoon: 12,
  evening: 18,
  night: 21,
};

export const REMINDER_LABELS: Record<ReminderSlot, string> = {
  morning: 'Morning · 8am',
  afternoon: 'Afternoon · 12pm',
  evening: 'Evening · 6pm',
  night: 'Night · 9pm',
};

const PREF_KEY = 'sahaj_digest_reminder';
const LAST_AUTO_KEY = 'sahaj_digest_last_auto';

export function readReminder(): DigestReminder | null {
  try {
    const raw = localStorage.getItem(PREF_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DigestReminder>;
    if (parsed.slot && parsed.slot in REMINDER_HOURS) {
      return { slot: parsed.slot, enabled: !!parsed.enabled };
    }
  } catch {
    // ignore malformed storage
  }
  return null;
}

export function writeReminder(pref: DigestReminder): void {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify(pref));
  } catch {
    // storage may be unavailable
  }
}

/** True if an enabled reminder is due today and hasn't already auto-fired. */
export function isReminderDue(pref: DigestReminder | null, now: Date): boolean {
  if (!pref || !pref.enabled) return false;
  if (now.getHours() < REMINDER_HOURS[pref.slot]) return false;
  const today = now.toISOString().slice(0, 10);
  try {
    return localStorage.getItem(LAST_AUTO_KEY) !== today;
  } catch {
    return true;
  }
}

export function markReminderFired(now: Date): void {
  try {
    localStorage.setItem(LAST_AUTO_KEY, now.toISOString().slice(0, 10));
  } catch {
    // ignore
  }
}
