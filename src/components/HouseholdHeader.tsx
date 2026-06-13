// S2 — personalization header. Every value is a real field from the household
// constitution (GET /api/household): member count, diet, allergies, brand
// locks, and the monthly budget hint. No invented names.
import type { HouseholdProfile } from '@/core/types';

export function HouseholdHeader({ profile }: { profile: HouseholdProfile }) {
  const members = profile.members.length;
  const usual = Object.values(profile.brand_locks).join(' · ');
  const spend = profile.monthly_budget_hint.toLocaleString('en-IN');

  return (
    <div style={{
      background: '#F0F9FF',
      border: '1px solid #BAE6FD',
      borderRadius: '6px',
      padding: '12px 16px',
    }}>
      <div style={{
        fontSize: '13px',
        fontWeight: '500',
        color: '#0C4A6E',
        marginBottom: '6px',
      }}>
        Your household
      </div>
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '4px',
        fontSize: '12px',
        color: '#075985',
      }}>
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
