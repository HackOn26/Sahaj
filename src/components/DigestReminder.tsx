'use client';

// P10 — the digest ritual settings (no backend scheduling). Pick a time and
// toggle a daily reminder; stored in localStorage. The basket reads this on
// load and auto-generates once per day if the time has passed.
import { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import {
  REMINDER_LABELS,
  type DigestReminder as Pref,
  type ReminderSlot,
  readReminder,
  writeReminder,
} from '@/lib/reminder';
import { Select } from '@/components/ui/select';

const SLOTS: ReminderSlot[] = ['morning', 'afternoon', 'evening', 'night'];

export function DigestReminder() {
  const [pref, setPref] = useState<Pref>({ slot: 'evening', enabled: false });

  useEffect(() => {
    const stored = readReminder();
    if (stored) setPref(stored);
  }, []);

  const update = (next: Pref) => {
    setPref(next);
    writeReminder(next);
  };

  return (
    <div className="rounded-lg border border-border p-3.5">
      <div className="flex items-center gap-1.5 text-sm font-medium">
        <Bell className="h-3.5 w-3.5" />
        Daily digest reminder
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Swift auto-builds your basket at this time so it&apos;s ready when you open the app.
      </p>
      <div className="mt-3 flex items-center gap-2">
        <div className="flex-1">
          <Select
            value={pref.slot}
            onChange={(e) => update({ ...pref, slot: e.target.value as ReminderSlot })}
            aria-label="Reminder time"
          >
            {SLOTS.map((s) => (
              <option key={s} value={s}>
                {REMINDER_LABELS[s]}
              </option>
            ))}
          </Select>
        </div>
        <button
          role="switch"
          aria-checked={pref.enabled}
          onClick={() => update({ ...pref, enabled: !pref.enabled })}
          className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
            pref.enabled ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground'
          }`}
        >
          {pref.enabled ? 'Reminder on' : 'Remind me daily'}
        </button>
      </div>
    </div>
  );
}
