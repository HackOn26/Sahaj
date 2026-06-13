'use client';

// 3-step onboarding. Collects household name + size, diet, and allergies, then
// POSTs /api/household/create (which sets the session cookie) and moves on to
// the pantry scan. Styled to the current minimal theme.
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const DIET_OPTIONS = [
  { label: 'Vegetarian', diets: ['vegetarian'] },
  { label: 'Vegan', diets: ['vegan'] },
  { label: 'Jain', diets: ['jain'] },
  { label: 'No restrictions', diets: [] },
] as const;

// Allergy labels → the allergen tags products are tagged with.
const ALLERGY_OPTIONS = [
  { label: 'Peanut', tag: 'peanut' },
  { label: 'Gluten', tag: 'gluten' },
  { label: 'Dairy', tag: 'milk' },
  { label: 'Eggs', tag: 'eggs' },
] as const;

export function OnboardingWizard() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [members, setMembers] = useState(3);
  const [diet, setDiet] = useState<string>('Vegetarian');
  const [allergies, setAllergies] = useState<Set<string>>(new Set());
  const [noAllergies, setNoAllergies] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleAllergy = (tag: string) => {
    setNoAllergies(false);
    setAllergies((prev) => {
      const next = new Set(prev);
      if (next.has(tag)) next.delete(tag);
      else next.add(tag);
      return next;
    });
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const dietArr = DIET_OPTIONS.find((d) => d.label === diet)?.diets ?? [];
      await api.createHousehold({
        name: name.trim() || 'My household',
        member_count: members,
        diet: [...dietArr],
        allergies: noAllergies ? [] : [...allergies],
      });
      router.push('/pantry-scan');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
      setBusy(false);
    }
  };

  return (
    <section className="flex flex-col gap-6">
      {/* Step progress */}
      <div className="flex items-center gap-1.5" aria-hidden>
        {[1, 2, 3].map((n) => (
          <span
            key={n}
            className={cn('h-1 flex-1 rounded-full', n <= step ? 'bg-primary' : 'bg-muted')}
          />
        ))}
      </div>

      {step === 1 && (
        <div className="flex flex-col gap-5">
          <div>
            <h1 className="t-h1">Who&apos;s in your household?</h1>
            <p className="mt-1 t-body t-muted">We tune basket sizes to your home.</p>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="hh-name">Household name</Label>
            <Input
              id="hh-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. The Sharmas"
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="hh-members">Members: {members}</Label>
            <input
              id="hh-members"
              type="range"
              min={1}
              max={6}
              value={members}
              onChange={(e) => setMembers(Number(e.target.value))}
              className="h-5 w-full cursor-pointer accent-[var(--primary)]"
              aria-label="Number of members"
            />
            <div className="flex justify-between t-small t-muted">
              <span>1</span>
              <span>6</span>
            </div>
          </div>
          <Button className="w-full" onClick={() => setStep(2)}>
            Continue
          </Button>
        </div>
      )}

      {step === 2 && (
        <div className="flex flex-col gap-5">
          <div>
            <h1 className="t-h1">Any dietary preferences?</h1>
            <p className="mt-1 t-body t-muted">We&apos;ll only ever suggest food that fits.</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {DIET_OPTIONS.map((opt) => (
              <Button
                key={opt.label}
                variant={diet === opt.label ? 'default' : 'secondary'}
                onClick={() => setDiet(opt.label)}
              >
                {opt.label}
              </Button>
            ))}
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setStep(1)}>
              Back
            </Button>
            <Button className="flex-1" onClick={() => setStep(3)}>
              Continue
            </Button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="flex flex-col gap-5">
          <div>
            <h1 className="t-h1">Any allergies?</h1>
            <p className="mt-1 t-body t-muted">
              These become a hard block — flagged items can never enter your basket.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {ALLERGY_OPTIONS.map((opt) => (
              <Button
                key={opt.tag}
                size="sm"
                variant={!noAllergies && allergies.has(opt.tag) ? 'default' : 'secondary'}
                onClick={() => toggleAllergy(opt.tag)}
              >
                {opt.label}
              </Button>
            ))}
            <Button
              size="sm"
              variant={noAllergies ? 'default' : 'secondary'}
              onClick={() => {
                setNoAllergies(true);
                setAllergies(new Set());
              }}
            >
              None
            </Button>
          </div>
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive-soft px-4 py-3 text-sm text-destructive"
            >
              {error}
            </div>
          )}
          <div className="rounded-lg border border-border bg-muted/40 p-4 t-small t-muted">
            Next: a quick pantry check so your first basket already knows what you have.
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setStep(2)} disabled={busy}>
              Back
            </Button>
            <Button className="flex-1" onClick={submit} disabled={busy}>
              {busy ? 'Setting up…' : 'Create household'}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
