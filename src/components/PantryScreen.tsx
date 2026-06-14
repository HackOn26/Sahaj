'use client';

// Phase 5 — what Sahaj currently believes you have at home. Real pantry-twin
// data from GET /api/household: estimated stock, stockout risk, and how
// confident the rate estimate is. "Mark as finished" feeds the state engine.
import { useCallback, useEffect, useState } from 'react';
import { Gauge, Sparkles } from 'lucide-react';
import { api, type IntelligenceReport, type ProductLite } from '@/lib/client';
import { cn } from '@/lib/utils';
import { ProductImage } from './ProductImage';
import type { PantryState } from '@/core/types';

type Catalog = Map<string, ProductLite>;
type ReorderEntry = IntelligenceReport['reorder'][number];
type PackFitEntry = IntelligenceReport['pack_fit'][number];

/** "~3d cover" / "~∞ cover" — a subtle days-of-cover hint from the reorder model. */
function coverLabel(daysCover: number): string {
  if (!Number.isFinite(daysCover)) return '~∞ cover';
  return `~${Math.max(0, Math.round(daysCover))}d cover`;
}

function riskLabel(p: number): { label: string; cls: string } {
  if (p > 0.6) return { label: 'Running low', cls: 'bg-destructive-soft text-destructive' };
  if (p >= 0.3) return { label: 'Getting low', cls: 'bg-warning-soft text-warning' };
  return { label: 'Well stocked', cls: 'bg-success-soft text-success' };
}

/** Days until the estimated stock hits zero at the learned consumption rate. */
function daysToRunOut(stock: number, ratePerDay: number): number | null {
  if (ratePerDay <= 0) return null;
  return Math.max(0, Math.round(stock / ratePerDay));
}

/** "0.4/day" — the learned per-day consumption rate, in packs. */
function rateLabel(ratePerDay: number): string {
  if (ratePerDay <= 0) return '—';
  return `${ratePerDay.toFixed(ratePerDay < 1 ? 2 : 1)}/day`;
}

function runOutLabel(days: number | null): string {
  if (days === null) return 'rate still learning';
  if (days <= 0) return 'out now';
  if (days === 1) return '~1 day left';
  return `~${days} days left`;
}

export function PantryScreen() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [pantry, setPantry] = useState<PantryState[]>([]);
  const [reorderMap, setReorderMap] = useState<Map<string, ReorderEntry>>(new Map());
  const [packFitMap, setPackFitMap] = useState<Map<string, PackFitEntry>>(new Map());
  const [busy, setBusy] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [products, household] = await Promise.all([api.getCatalog(), api.getHousehold()]);
      setCatalog(new Map(products.map((p) => [p.product_id, p])));
      setPantry(household.pantry);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'failed to load');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Shopping-intelligence overlay (reorder points + pack-fit), keyed by product.
  // Best-effort: if it fails, the cards simply render without the extra signals.
  useEffect(() => {
    let cancelled = false;
    api
      .getIntelligence()
      .then((report) => {
        if (cancelled) return;
        setReorderMap(new Map(report.reorder.map((r) => [r.product_id, r])));
        setPackFitMap(new Map(report.pack_fit.map((p) => [p.product_id, p])));
      })
      .catch(() => {
        if (cancelled) return;
        setReorderMap(new Map());
        setPackFitMap(new Map());
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const markEmpty = async (sku: string) => {
    setBusy(sku);
    try {
      await api.markEmpty(sku);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'failed');
    } finally {
      setBusy(null);
    }
  };

  const addToBasket = async (sku: string) => {
    setAdding(sku);
    try {
      await api.addItem(sku);
      setError(null);
      // Show success briefly
      setTimeout(() => setAdding(null), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'failed to add');
      setAdding(null);
    }
  };

  const name = (sku: string) => catalog?.get(sku)?.name ?? sku;
  const category = (sku: string) => catalog?.get(sku)?.category ?? 'other';

  // Group by category, only SKUs that resolve to a real product.
  const groups = new Map<string, PantryState[]>();
  for (const s of pantry) {
    if (!catalog?.has(s.sku)) continue;
    const cat = category(s.sku);
    const list = groups.get(cat) ?? [];
    list.push(s);
    groups.set(cat, list);
  }
  const orderedCats = [...groups.keys()].sort();

  return (
    <section className="flex flex-col gap-6">
      <div>
        <h1 className="t-h1">Your pantry</h1>
        <p className="mt-1 t-body t-muted">
          You never typed any of this — it&apos;s inferred from your order history and kept current automatically. Tap
          &ldquo;Mark as finished&rdquo; only if we got something wrong.
        </p>
        <div
          className="mt-3 inline-flex items-center gap-2 rounded-md px-3 py-1.5"
          style={{ background: 'var(--brand-soft)', color: 'var(--brand-text)' }}
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="t-small font-medium">
            Consumption rate &amp; days-to-run-out are learned automatically from your orders — no manual input.
          </span>
        </div>
        <p className="mt-2 inline-flex items-center gap-1.5 t-small t-muted">
          <Gauge className="h-3.5 w-3.5 shrink-0" aria-hidden />
          Reorder points are computed at a 95% never-run-out service level (safety-stock science).
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-md border border-destructive/30 bg-destructive-soft px-3 py-2 text-sm text-destructive">
          {error}
        </div>
      )}

      {pantry.length === 0 && !error && (
        <p className="text-sm text-muted-foreground">
          Nothing tracked yet. Confirm a basket or run the pantry scan to start learning.
        </p>
      )}

      {orderedCats.map((cat) => (
        <div key={cat} className="flex flex-col gap-3">
          <div className="swiss-section-label" style={{ paddingBottom: 0 }}>
            {cat.replace(/_/g, ' ')}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {groups.get(cat)?.map((s) => {
              const pctFull = Math.max(0, Math.min(100, (s.est_stock_units / 2.0) * 100));
              const risk = riskLabel(s.p_stockout_next_cycle);
              const confident = s.rate_confidence >= 0.5;
              const runOut = daysToRunOut(s.est_stock_units, s.consumption_rate_per_day);
              const reorder = reorderMap.get(s.sku);
              const packFit = packFitMap.get(s.sku);
              return (
                <div key={s.sku} className="flex gap-3 rounded-lg border border-border bg-card p-3.5 shadow-sm">
                  <ProductImage
                    productId={s.sku}
                    category={category(s.sku)}
                    name={name(s.sku)}
                    size={48}
                    className="shrink-0 rounded-md"
                  />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <span className="min-w-0 truncate text-sm font-medium">{name(s.sku)}</span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {reorder &&
                          (reorder.reorder_now ? (
                            <span
                              className="rounded-md bg-destructive-soft px-1.5 py-0.5 text-[11px] font-medium text-destructive"
                              title="Estimated stock is at or below the reorder point (95% never-run-out service level)."
                            >
                              Reorder now
                            </span>
                          ) : (
                            <span
                              className="t-small tabular-nums t-subtle"
                              title="Days of cover left before the reorder point, from the safety-stock model."
                            >
                              {coverLabel(reorder.days_cover)}
                            </span>
                          ))}
                        <span className={cn('rounded-md px-1.5 py-0.5 text-[11px] font-medium', risk.cls)}>
                          {risk.label}
                        </span>
                      </div>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-foreground transition-[width] duration-500 ease-out motion-reduce:transition-none"
                        style={{ width: `${pctFull}%` }}
                      />
                    </div>

                    {/* Learned pantry-twin metrics */}
                    <dl className="mt-2 grid grid-cols-3 gap-1.5">
                      <div>
                        <dt className="text-[10px] uppercase tracking-wide t-subtle">Stock</dt>
                        <dd className="t-small font-medium tabular-nums text-foreground">
                          {s.est_stock_units.toFixed(1)} packs
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] uppercase tracking-wide t-subtle">Rate</dt>
                        <dd className="t-small font-medium tabular-nums text-foreground">
                          {rateLabel(s.consumption_rate_per_day)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] uppercase tracking-wide t-subtle">Runs out</dt>
                        <dd className="t-small font-medium tabular-nums text-foreground">{runOutLabel(runOut)}</dd>
                      </div>
                    </dl>

                    {/* Pack-fit signal — only present for SKUs the model flags as mis-sized. */}
                    {packFit && (
                      <div className="mt-2">
                        <span
                          className={cn(
                            'badge',
                            packFit.verdict === 'too_big' ? 'badge-warning' : 'badge-neutral',
                          )}
                          title={packFit.rationale}
                        >
                          {packFit.verdict === 'too_small' ? 'Bigger pack' : 'Smaller pack'}
                        </span>
                        <p className="mt-1 t-small t-muted">{packFit.rationale}</p>
                      </div>
                    )}

                    <div className="mt-2 flex items-center justify-between gap-2 border-t border-border pt-2">
                      <span className="t-small t-muted">
                        {confident ? 'High confidence' : 'Learning'} ·{' '}
                        {Math.round(s.p_stockout_next_cycle * 100)}% stockout risk
                      </span>
                      <div className="flex shrink-0 gap-2">
                        <button
                          onClick={() => addToBasket(s.sku)}
                          disabled={adding === s.sku}
                          className="rounded px-2 py-1 text-xs font-medium transition-colors disabled:opacity-50"
                          style={{
                            background: adding === s.sku ? 'var(--success-bg)' : 'var(--brand)',
                            color: adding === s.sku ? 'var(--success-text)' : '#0F1111',
                          }}
                        >
                          {adding === s.sku ? '✓ Added' : '+ Basket'}
                        </button>
                        <button
                          onClick={() => markEmpty(s.sku)}
                          disabled={busy === s.sku}
                          className="shrink-0 rounded text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
                        >
                          {busy === s.sku ? 'Saving…' : 'Mark as finished'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}
