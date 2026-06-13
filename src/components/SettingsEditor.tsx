'use client';

// Screen 3 — the household constitution editor. Diet, allergies, brand locks,
// substitution policy, and per-category autopilot. Saving PUTs /api/household,
// the only constitution-mutation path (invariant #6). Changes flow into the
// next solve/digest (e.g. setting a category's autopilot to "off" drops it
// from the digest). The feedback box lands in M7.
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client';
import type {
  AutopilotLevel,
  Diet,
  FeedbackRule,
  HouseholdProfile,
  SubstitutionPolicy,
} from '@/core/types';

const DIETS: Diet[] = ['vegetarian', 'vegan', 'eggetarian', 'non_vegetarian', 'jain'];
const POLICIES: SubstitutionPolicy[] = [
  'exact_only',
  'same_brand',
  'cheaper_ok',
  'ask_before_substitute',
];
const AUTOPILOT: AutopilotLevel[] = ['off', 'suggest', 'prefill'];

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
    return <p className="text-sm text-stone-500">{status ?? 'Loading constitution…'}</p>;
  }

  const toggleDiet = (d: Diet) =>
    setProfile({
      ...profile,
      diet: profile.diet.includes(d) ? profile.diet.filter((x) => x !== d) : [...profile.diet, d],
    });

  const autopilotCategories = [
    ...new Set([...Object.keys(profile.autopilot), ...Object.keys(profile.category_criticality)]),
  ].sort();

  return (
    <section className="space-y-5">
      <h1 className="text-xl font-semibold">Constitution</h1>

      <Field label="Diet">
        <div className="flex flex-wrap gap-2">
          {DIETS.map((d) => (
            <button
              key={d}
              onClick={() => toggleDiet(d)}
              className={`rounded-full px-3 py-1 text-sm ${
                profile.diet.includes(d)
                  ? 'bg-emerald-600 text-white'
                  : 'bg-stone-100 text-stone-600'
              }`}
            >
              {d.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
      </Field>

      <Field label="Allergies (comma separated)">
        <input
          value={profile.allergies.join(', ')}
          onChange={(e) =>
            setProfile({
              ...profile,
              allergies: e.target.value
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
            })
          }
          className="w-full rounded-md border border-stone-300 px-2 py-1.5 text-sm"
        />
      </Field>

      <Field label="Substitution policy">
        <select
          value={profile.substitution_policy}
          onChange={(e) =>
            setProfile({ ...profile, substitution_policy: e.target.value as SubstitutionPolicy })
          }
          className="w-full rounded-md border border-stone-300 px-2 py-1.5 text-sm"
        >
          {POLICIES.map((p) => (
            <option key={p} value={p}>
              {p.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Brand locks">
        <div className="space-y-1.5">
          {Object.entries(profile.brand_locks).map(([category, brand]) => (
            <div key={category} className="flex items-center gap-2 text-sm">
              <span className="w-24 shrink-0 text-stone-500">{category}</span>
              <input
                value={brand}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    brand_locks: { ...profile.brand_locks, [category]: e.target.value },
                  })
                }
                className="flex-1 rounded-md border border-stone-300 px-2 py-1 text-sm"
              />
            </div>
          ))}
        </div>
      </Field>

      <Field label="Autopilot per category">
        <div className="grid grid-cols-2 gap-2">
          {autopilotCategories.map((category) => {
            const value = profile.autopilot[category] ?? 'prefill';
            return (
              <label key={category} className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate text-stone-600">{category}</span>
                <select
                  value={value}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      autopilot: { ...profile.autopilot, [category]: e.target.value as AutopilotLevel },
                    })
                  }
                  className="rounded-md border border-stone-300 px-1.5 py-1 text-xs"
                >
                  {AUTOPILOT.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </label>
            );
          })}
        </div>
      </Field>

      <div className="flex items-center gap-3">
        <button
          onClick={save}
          disabled={busy}
          className="rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          Save constitution
        </button>
        {status && <span className="text-xs text-stone-500">{status}</span>}
      </div>

      <Field label="Tell Sahaj about a past order">
        <textarea
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder="e.g. this bread was stale — never again"
          rows={2}
          className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
        />
        <button
          onClick={sendFeedback}
          disabled={busy || !feedback.trim()}
          className="mt-1 rounded-lg border border-stone-300 px-4 py-2 text-sm text-stone-700 disabled:opacity-50"
        >
          Send feedback
        </button>
        {feedbackStatus && <p className="mt-1 text-xs text-emerald-700">{feedbackStatus}</p>}
      </Field>

      {rules.length > 0 && (
        <Field label="Learned rules">
          <ul className="space-y-1">
            {rules.map((r, i) => (
              <li key={`${r.product_id}-${i}`} className="text-xs text-stone-600">
                <span
                  className={`mr-1 rounded px-1.5 py-0.5 font-medium ${
                    r.rule === 'avoid' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'
                  }`}
                >
                  {r.rule}
                </span>
                {r.reason} <span className="text-stone-400">({r.product_id})</span>
              </li>
            ))}
          </ul>
        </Field>
      )}
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="text-xs font-medium uppercase tracking-wide text-stone-400">{label}</div>
      {children}
    </div>
  );
}
