'use client';

// No-auth persona switcher. Lets a demo viewer step through the seeded
// households (The Sharmas, Priya, The Vermas) to see how the SAME engine
// personalises differently — different diet, budget, cadence, co-purchases.
// Switching sets the sahaj_household_id cookie and reloads so every screen
// refetches for the chosen household.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus, Users } from 'lucide-react';
import { api, type HouseholdSummary } from '@/lib/client';
import { Select } from '@/components/ui/select';

export function UserSwitcher() {
  const [households, setHouseholds] = useState<HouseholdSummary[]>([]);
  const [active, setActive] = useState<string>('');
  const [switching, setSwitching] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .listHouseholds()
      .then((res) => {
        if (cancelled) return;
        setHouseholds(res.households);
        setActive(res.active);
      })
      .catch(() => {
        // Non-fatal: switcher just stays empty if the list call fails.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function onChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const id = e.target.value;
    if (id === active || switching) return;
    setSwitching(true);
    try {
      await api.switchHousehold(id);
      // Reload so server-rendered data (digest, pantry, settings) refetches.
      window.location.reload();
    } catch {
      setSwitching(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      {households.length > 1 && (
        <label className="flex items-center gap-1.5" title="Switch household (demo — no login)">
          <Users className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
          <span className="sr-only">Active household</span>
          <Select
            value={active}
            onChange={onChange}
            disabled={switching}
            aria-label="Switch household"
            className="h-7 w-auto min-w-[7rem] pr-7 text-xs"
          >
            {households.map((h) => (
              <option key={h.household_id} value={h.household_id}>
                {h.label} · {h.members}p
              </option>
            ))}
          </Select>
        </label>
      )}
      <Link
        href="/onboarding"
        title="Add a new household (demo — no login)"
        className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <Plus className="h-3.5 w-3.5" aria-hidden />
        <span>Add household</span>
      </Link>
    </div>
  );
}
