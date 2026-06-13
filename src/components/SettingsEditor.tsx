'use client';

// Screen 3 — the household constitution editor. Saving PUTs /api/household
// (the only constitution-mutation path). Changes flow into the next solve.
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client';
import type {
  AutopilotLevel,
  Diet,
  FeedbackRule,
  HouseholdProfile,
  SubstitutionPolicy,
} from '@/core/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';

const DIETS: Diet[] = ['vegetarian', 'vegan', 'eggetarian', 'non_vegetarian', 'jain'];
const POLICIES: SubstitutionPolicy[] = ['exact_only', 'same_brand', 'cheaper_ok', 'ask_before_substitute'];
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
    return <p className="text-sm text-muted-foreground">{status ?? 'Loading constitution…'}</p>;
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
    <section className="space-y-7">
      <h1 className="text-lg font-semibold tracking-tight">Constitution</h1>

      <Field label="Diet">
        <div className="flex flex-wrap gap-2">
          {DIETS.map((d) => (
            <Button
              key={d}
              size="sm"
              variant={profile.diet.includes(d) ? 'default' : 'secondary'}
              onClick={() => toggleDiet(d)}
            >
              {d.replace(/_/g, ' ')}
            </Button>
          ))}
        </div>
      </Field>

      <Field label="Allergies">
        <Input
          value={profile.allergies.join(', ')}
          onChange={(e) =>
            setProfile({
              ...profile,
              allergies: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
            })
          }
          placeholder="comma separated"
        />
      </Field>

      <Field label="Substitution policy">
        <Select
          value={profile.substitution_policy}
          onChange={(e) => setProfile({ ...profile, substitution_policy: e.target.value as SubstitutionPolicy })}
        >
          {POLICIES.map((p) => (
            <option key={p} value={p}>
              {p.replace(/_/g, ' ')}
            </option>
          ))}
        </Select>
      </Field>

      <Field label="Brand locks">
        <div className="space-y-2">
          {Object.entries(profile.brand_locks).map(([category, brand]) => (
            <div key={category} className="flex items-center gap-3">
              <span className="w-24 shrink-0 text-sm text-muted-foreground">{category}</span>
              <Input
                value={brand}
                onChange={(e) =>
                  setProfile({ ...profile, brand_locks: { ...profile.brand_locks, [category]: e.target.value } })
                }
              />
            </div>
          ))}
        </div>
      </Field>

      <Field label="Autopilot">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {autopilotCategories.map((category) => (
            <div key={category} className="flex items-center justify-between gap-3">
              <span className="truncate text-sm text-muted-foreground">{category}</span>
              <div className="w-28 shrink-0">
                <Select
                  value={profile.autopilot[category] ?? 'prefill'}
                  onChange={(e) =>
                    setProfile({ ...profile, autopilot: { ...profile.autopilot, [category]: e.target.value as AutopilotLevel } })
                  }
                >
                  {AUTOPILOT.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          ))}
        </div>
      </Field>

      <div className="flex items-center gap-3">
        <Button onClick={save} disabled={busy}>
          Save constitution
        </Button>
        {status && <span className="text-xs text-muted-foreground">{status}</span>}
      </div>

      <div className="h-px bg-border" />

      <Field label="Tell Sahaj about a past order">
        <Textarea
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder="e.g. this bread was stale — never again"
          rows={2}
        />
        <Button variant="outline" size="sm" className="mt-2" onClick={sendFeedback} disabled={busy || !feedback.trim()}>
          Send feedback
        </Button>
        {feedbackStatus && <p className="mt-2 text-xs text-muted-foreground">{feedbackStatus}</p>}
      </Field>

      {rules.length > 0 && (
        <Field label="Learned rules">
          <ul className="space-y-2">
            {rules.map((r, i) => (
              <li key={`${r.product_id}-${i}`} className="flex items-start gap-2 text-xs text-muted-foreground">
                <Badge variant="outline" className={r.rule === 'avoid' ? 'text-destructive' : ''}>
                  {r.rule}
                </Badge>
                <span className="leading-relaxed">
                  {r.reason} <span className="text-muted-foreground/70">({r.product_id})</span>
                </span>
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
    <div className="space-y-2">
      <Label>{label}</Label>
      {children}
    </div>
  );
}
