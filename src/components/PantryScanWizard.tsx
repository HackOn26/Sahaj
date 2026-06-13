'use client';

// Quick pantry scan. For ~12 common staples the user taps one of three states;
// each staple maps to a real catalog product and we POST pantry priors so the
// first digest already knows the home. Styled to the current minimal theme.
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, type ProductLite } from '@/lib/client';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ProductImage } from '@/components/ProductImage';

type ScanState = 'plenty' | 'low' | 'none';

const STAPLES: { category: string; label: string }[] = [
  { category: 'milk', label: 'Milk' },
  { category: 'atta', label: 'Atta' },
  { category: 'rice', label: 'Rice' },
  { category: 'oil', label: 'Oil' },
  { category: 'bread', label: 'Bread' },
  { category: 'eggs', label: 'Eggs' },
  { category: 'paneer', label: 'Paneer / tofu' },
  { category: 'tea', label: 'Tea' },
  { category: 'coffee', label: 'Coffee' },
  { category: 'detergent', label: 'Detergent' },
  { category: 'soap', label: 'Soap' },
  { category: 'vegetable', label: 'Vegetables' },
];

const STATE_LABELS: { state: ScanState; label: string }[] = [
  { state: 'plenty', label: 'Have plenty' },
  { state: 'low', label: 'Running low' },
  { state: 'none', label: "Don't use" },
];

export function PantryScanWizard() {
  const router = useRouter();
  const [skuByCategory, setSkuByCategory] = useState<Map<string, ProductLite>>(new Map());
  const [choices, setChoices] = useState<Map<string, ScanState>>(new Map());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getCatalog()
      .then((products) => {
        const byCat = new Map<string, ProductLite>();
        for (const p of products) {
          if (!byCat.has(p.category)) byCat.set(p.category, p);
        }
        setSkuByCategory(byCat);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'failed to load'));
  }, []);

  const choose = (category: string, state: ScanState) => {
    setChoices((prev) => {
      const next = new Map(prev);
      next.set(category, state);
      return next;
    });
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const entries = [...choices.entries()].flatMap(([category, state]) => {
        const product = skuByCategory.get(category);
        return product ? [{ sku: product.product_id, state }] : [];
      });
      await api.applyPantryScan(entries);
      router.push('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
      setBusy(false);
    }
  };

  const visible = STAPLES.filter((s) => skuByCategory.has(s.category));

  return (
    <section className="flex flex-col gap-5 pb-24">
      <div>
        <h1 className="t-h1">What&apos;s in your kitchen?</h1>
        <p className="mt-1 t-body t-muted">
          A quick tap for each — Sahaj uses this to build your first basket. Skip anything you&apos;re
          unsure of.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive-soft px-4 py-3 text-sm text-destructive"
        >
          {error}
        </div>
      )}

      <ul className="flex flex-col gap-2.5">
        {visible.map((staple) => {
          const product = skuByCategory.get(staple.category);
          const chosen = choices.get(staple.category);
          return (
            <li key={staple.category} className="swiss-card flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3 sm:w-44 sm:shrink-0">
                {product && (
                  <ProductImage
                    productId={product.product_id}
                    category={product.category}
                    name={product.name}
                    size={40}
                    className="shrink-0 rounded-md"
                  />
                )}
                <div className="min-w-0">
                  <div className="t-h3 truncate">{staple.label}</div>
                  {product && <div className="t-small t-muted truncate">{product.name}</div>}
                </div>
              </div>
              <div className="grid flex-1 grid-cols-3 gap-1.5">
                {STATE_LABELS.map(({ state, label }) => (
                  <button
                    key={state}
                    onClick={() => choose(staple.category, state)}
                    aria-pressed={chosen === state}
                    className={cn(
                      'rounded-md border px-2 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
                      chosen === state
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border text-muted-foreground hover:bg-muted',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>

      <div className="sticky bottom-0 border-t border-border bg-background/95 py-3 backdrop-blur-sm">
        <Button className="w-full" size="lg" onClick={submit} disabled={busy}>
          {busy ? 'Saving…' : choices.size > 0 ? `Done — ${choices.size} marked` : 'Skip for now'}
        </Button>
      </div>
    </section>
  );
}
