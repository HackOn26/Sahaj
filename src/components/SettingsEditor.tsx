'use client';

// Screen 3 — the household constitution editor. Saving PUTs /api/household
// (the only constitution-mutation path). Changes flow into the next solve.
import { useCallback, useEffect, useState } from 'react';
import { Ban, Users } from 'lucide-react';
import { api } from '@/lib/client';
import { cn } from '@/lib/utils';
import { CATEGORIES } from '@/core/types';
import type {
  AutopilotLevel,
  Diet,
  FeedbackRule,
  HouseholdProfile,
  SubstitutionPolicy,
} from '@/core/types';

const DIETS: Diet[] = ['vegetarian', 'vegan', 'eggetarian', 'non_vegetarian', 'jain'];
const POLICIES: SubstitutionPolicy[] = ['exact_only', 'same_brand', 'cheaper_ok', 'ask_before_substitute'];
const AUTOPILOT: AutopilotLevel[] = ['off', 'suggest', 'prefill'];

const selectClass =
  'w-full appearance-none rounded-md border border-border bg-card px-3 py-2 pr-8 text-sm text-foreground outline-none transition-colors focus:border-foreground/40';
const selectStyle: React.CSSProperties = {
  backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath fill='%2357575E' d='M6 8L1 3h10z'/%3E%3C/svg%3E")`,
  backgroundRepeat: 'no-repeat',
  backgroundPosition: 'right 10px center',
};

function autopilotColor(level: AutopilotLevel): string {
  if (level === 'off') return 'var(--status-danger-text)';
  if (level === 'suggest') return 'var(--status-warning-text)';
  return 'var(--brand)';
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="swiss-section-label border-b border-border pb-2" style={{ paddingBottom: 8 }}>
        {title}
      </h2>
      {children}
    </section>
  );
}

export function SettingsEditor() {
  const [profile, setProfile] = useState<HouseholdProfile | null>(null);
  const [rules, setRules] = useState<FeedbackRule[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [feedbackStatus, setFeedbackStatus] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { profile: p, rules: r } = await api.getHousehold();
    setProfile(p);
    setRules(r);
  }, []);

  const sendFeedback = async () => {
    if (!feedback.trim()) return;
    setBusy(true);
    setFeedbackStatus(null);
    try {
      const result = await api.postFeedback(feedback);
      if (result.ok && result.rules) {
        const reason = result.rules[0]?.reason ?? 'Noted.';
        setFeedbackStatus(`Got it — ${reason} It won't be suggested again.`);
        setFeedback('');
        await load();
      } else if (result.parseFailed) {
        setFeedbackStatus(result.parseFailed.clarify);
      }
    } catch (err) {
      setFeedbackStatus(err instanceof Error ? err.message : 'failed');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void load().catch((err) => setStatus(err instanceof Error ? err.message : 'load failed'));
  }, [load]);

  const save = async () => {
    if (!profile) return;
    setBusy(true);
    setStatus(null);
    try {
      await api.putHousehold(profile);
      setStatus('Saved. This changes your next digest and baskets.');
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'save failed');
    } finally {
      setBusy(false);
    }
  };

  if (!profile) {
    return <p className="text-sm text-muted-foreground">{status ?? 'Loading constitution…'}</p>;
  }

  const toggleDiet = (d: Diet) =>
    setProfile({
      ...profile,
      diet: profile.diet.includes(d) ? profile.diet.filter((x) => x !== d) : [...profile.diet, d],
    });

  // Show EVERY catalog category (not just the ones already in this household's
  // map) so any category can be configured; unset ones default to 'prefill'.
  const autopilotCategories = [...CATEGORIES].sort();

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-7">
      {/* Page header */}
      <div className="border-b border-border pb-4">
        <h1 className="t-h1">Constitution</h1>
        <p className="mt-1 t-body t-muted">
          The household rules every basket obeys. Saved changes flow into your next digest.
        </p>
      </div>

      {/* Diet */}
      <Section title="Diet">
        <div className="flex flex-wrap gap-2">
          {DIETS.map((d) => {
            const active = profile.diet.includes(d);
            return (
              <button
                key={d}
                onClick={() => toggleDiet(d)}
                aria-pressed={active}
                className={cn(
                  'rounded-md border px-3.5 py-1.5 text-[13px] capitalize transition-colors',
                  active ? 'font-medium' : 'border-border text-muted-foreground hover:bg-muted',
                )}
                style={
                  active
                    ? { borderColor: 'var(--brand)', background: 'var(--brand-soft)', color: 'var(--brand-text)' }
                    : undefined
                }
              >
                {d.replace(/_/g, ' ')}
              </button>
            );
          })}
        </div>
      </Section>

      {/* Allergies */}
      <Section title="Allergies">
        {profile.allergies.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-destructive/30 bg-destructive-soft px-3.5 py-2.5">
            <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-destructive">
              <Ban className="h-3.5 w-3.5 shrink-0" aria-hidden />
              {profile.allergies.join(', ')}
            </span>
            <span className="text-xs text-destructive/70">All products containing these are blocked</span>
          </div>
        )}
        <input
          type="text"
          value={profile.allergies.join(', ')}
          onChange={(e) =>
            setProfile({
              ...profile,
              allergies: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
            })
          }
          placeholder="comma separated (e.g. peanut, shellfish)"
        />
      </Section>

      {/* Substitution policy */}
      <Section title="Substitution policy">
        <select
          value={profile.substitution_policy}
          onChange={(e) => setProfile({ ...profile, substitution_policy: e.target.value as SubstitutionPolicy })}
          className={selectClass}
          style={selectStyle}
        >
          {POLICIES.map((p) => (
            <option key={p} value={p}>
              {p.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
      </Section>

      {/* Delivery — society mode */}
      <Section title="Delivery">
        <div className="flex items-start justify-between gap-4 rounded-lg border border-border bg-card p-4">
          <div className="flex min-w-0 items-start gap-3">
            <span
              className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-md"
              style={{ background: 'var(--brand-soft)', color: 'var(--brand)' }}
              aria-hidden
            >
              <Users className="h-[18px] w-[18px]" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="t-h3">Society delivery — ₹0 delivery fee</span>
                <span className="badge badge-sim">Simulated</span>
              </div>
              <p className="mt-1 t-small t-muted leading-relaxed">
                Pool this order with neighbours in your society for a single batched drop. Waives the delivery fee on
                your basket.
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={profile.society_mode ?? false}
            aria-label="Society delivery"
            onClick={() => setProfile({ ...profile, society_mode: !(profile.society_mode ?? false) })}
            className="relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            style={{ background: profile.society_mode ? 'var(--brand)' : 'var(--border-strong)' }}
          >
            <span
              className={cn(
                'inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform',
                profile.society_mode ? 'translate-x-5' : 'translate-x-0.5',
              )}
            />
          </button>
        </div>
      </Section>

      {/* Brand locks */}
      <Section title="Brand locks">
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          {Object.entries(profile.brand_locks).map(([category, brand], i, arr) => (
            <div
              key={category}
              className={cn(
                'grid grid-cols-[120px_1fr] items-center gap-3 px-4 py-3 sm:grid-cols-[140px_1fr]',
                i < arr.length - 1 && 'border-b border-border',
              )}
            >
              <span className="t-small lowercase t-muted">{category}</span>
              <input
                type="text"
                value={brand}
                onChange={(e) =>
                  setProfile({ ...profile, brand_locks: { ...profile.brand_locks, [category]: e.target.value } })
                }
                className="font-medium"
              />
            </div>
          ))}
        </div>
      </Section>

      {/* Autopilot */}
      <Section title="Autopilot">
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-secondary px-4 py-3">
          <span className="t-small t-muted">Quick set all categories:</span>
          <button
            onClick={() => {
              const updated = { ...profile.autopilot };
              autopilotCategories.forEach(cat => { updated[cat] = 'off'; });
              setProfile({ ...profile, autopilot: updated });
            }}
            className="rounded border border-border bg-card px-3 py-1 text-xs font-medium transition-colors hover:bg-muted"
            style={{ color: autopilotColor('off') }}
          >
            All Off
          </button>
          <button
            onClick={() => {
              const updated = { ...profile.autopilot };
              autopilotCategories.forEach(cat => { updated[cat] = 'suggest'; });
              setProfile({ ...profile, autopilot: updated });
            }}
            className="rounded border border-border bg-card px-3 py-1 text-xs font-medium transition-colors hover:bg-muted"
            style={{ color: autopilotColor('suggest') }}
          >
            All Suggest
          </button>
          <button
            onClick={() => {
              const updated = { ...profile.autopilot };
              autopilotCategories.forEach(cat => { updated[cat] = 'prefill'; });
              setProfile({ ...profile, autopilot: updated });
            }}
            className="rounded border border-border bg-card px-3 py-1 text-xs font-medium transition-colors hover:bg-muted"
            style={{ color: autopilotColor('prefill') }}
          >
            All Prefill
          </button>
        </div>
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="grid grid-cols-[1fr_130px] gap-3 bg-secondary px-4 py-2.5">
            <span className="t-label t-muted">Category</span>
            <span className="t-label t-muted">Mode</span>
          </div>
          {autopilotCategories.map((category, i, arr) => {
            const level = profile.autopilot[category] ?? 'prefill';
            return (
              <div
                key={category}
                className={cn(
                  'grid grid-cols-[1fr_130px] items-center gap-3 px-4 py-2.5',
                  i < arr.length - 1 && 'border-b border-border',
                )}
              >
                <span className="text-sm capitalize text-foreground">{category}</span>
                <select
                  value={level}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      autopilot: { ...profile.autopilot, [category]: e.target.value as AutopilotLevel },
                    })
                  }
                  className={cn(selectClass, 'font-medium capitalize')}
                  style={{ ...selectStyle, color: autopilotColor(level) }}
                >
                  {AUTOPILOT.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
      </Section>

      {/* Save */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={save}
          disabled={busy}
          className="rounded-md bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95 disabled:opacity-60"
        >
          Save constitution
        </button>
        {status && <span className="t-small t-muted">{status}</span>}
      </div>

      {/* Feedback */}
      <Section title="Tell Swift about a past order">
        <textarea
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder="e.g. this bread was stale — never again"
          rows={3}
          className="resize-y"
        />
        <div>
          <button onClick={sendFeedback} disabled={busy || !feedback.trim()} className="btn-secondary">
            Send feedback
          </button>
        </div>
        {feedbackStatus && (
          <p className="t-small" style={{ color: 'var(--brand)' }}>
            {feedbackStatus}
          </p>
        )}
      </Section>

      {/* Learned rules */}
      {rules.length > 0 && (
        <Section title="Learned rules">
          <div className="rounded-lg border border-border bg-card p-4">
            {rules.map((r, i) => (
              <div
                key={`${r.product_id}-${i}`}
                className={cn(
                  'flex items-start gap-2.5',
                  i < rules.length - 1 && 'mb-3 border-b border-border pb-3',
                )}
              >
                <span className={cn('badge shrink-0 uppercase', r.rule === 'avoid' ? 'badge-danger' : 'badge-neutral')}>
                  {r.rule}
                </span>
                <span className="text-[13px] leading-relaxed text-foreground">
                  {r.reason} <span className="t-small t-subtle">({r.product_id})</span>
                </span>
              </div>
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}
