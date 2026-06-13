// S2 — personalization header. Every value is a real field from the household
// constitution (GET /api/household): member count, diet, allergies, brand
// locks, and the monthly budget hint. No invented names.
import type { HouseholdProfile } from '@/core/types';

export function HouseholdHeader({ profile }: { profile: HouseholdProfile }) {
  const members = profile.members.length;
  const usual = Object.values(profile.brand_locks).join(' · ');
  const spend = profile.monthly_budget_hint.toLocaleString('en-IN');

  return (
    <div className="rounded-lg border border-border bg-muted/40 p-3">
      <div className="text-sm font-medium">Your household</div>
      <div className="mt-1 flex flex-col gap-0.5 text-xs text-muted-foreground">
        <span>
          {members} {members === 1 ? 'member' : 'members'} · {profile.diet.join(', ')}
          {profile.allergies.length > 0 ? ` · avoids ${profile.allergies.join(', ')}` : ''}
        </span>
        {usual && <span>Your usual: {usual}</span>}
        <span>Typical spend ~₹{spend}/month</span>
      </div>
    </div>
  );
}
