// S2 — personalization header. Every value is a real field from the household
// constitution (GET /api/household): member count, diet, allergies, brand
// locks, and the monthly budget hint. No invented names.
import { Home } from 'lucide-react';
import type { HouseholdProfile } from '@/core/types';

export function HouseholdHeader({ profile }: { profile: HouseholdProfile }) {
  const members = profile.members.length;
  const usual = Object.values(profile.brand_locks).join(' · ');
  const spend = profile.monthly_budget_hint.toLocaleString('en-IN');

  return (
    <div className="swiss-card flex items-start gap-3">
      <span
        className="grid h-9 w-9 shrink-0 place-items-center rounded-md"
        style={{ background: 'var(--brand-soft)', color: 'var(--brand)' }}
        aria-hidden
      >
        <Home className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="t-h3">Your household</div>
        <dl className="mt-1.5 flex flex-col gap-1">
          <div className="t-small t-muted">
            {members} {members === 1 ? 'member' : 'members'} · {profile.diet.join(', ')}
            {profile.allergies.length > 0 ? ` · avoids ${profile.allergies.join(', ')}` : ''}
          </div>
          {usual && (
            <div className="t-small t-muted">
              <span className="t-subtle">Your usual:</span> {usual}
            </div>
          )}
          <div className="t-small t-muted">
            <span className="t-subtle">Typical spend</span> ~₹{spend}/month
          </div>
        </dl>
      </div>
    </div>
  );
}
