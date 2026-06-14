'use client';

// Screen 1 — the draft basket review, laid out as a professional e-commerce
// cart: a main column of line items + predictive context on the left, and a
// sticky "Order summary" rail on the right (a sticky bottom bar on mobile).
// Every line shows its real reason, confidence, and self-checks; the pantry-diff
// "already have" section shows what was deliberately NOT bought; fees are
// itemised. Never auto-charges: an order is created only by Confirm.
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  ChevronDown,
  Clock,
  Gauge,
  Lightbulb,
  Minus,
  PackageCheck,
  Plus,
  Search,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Users,
} from 'lucide-react';
import { api, type IntelligenceReport, type ProductLite, type SuggestionLine } from '@/lib/client';
import { assemblySeconds, formatBestBefore, rupees, swapAxisLabel } from '@/lib/format';
import type { CartLine, DraftBasket as Draft, HouseholdProfile, Order, PantryState } from '@/core/types';
import { CompletenessBar } from './chips';
import { BudgetBar } from './BudgetBar';
import { AddItem } from './AddItem';
import { HouseholdHeader } from './HouseholdHeader';
import { FeedbackPrompt } from './FeedbackPrompt';
import { ProductImage } from './ProductImage';
import { TripForecastCard } from './TripForecastCard';
import { DigestReminder } from './DigestReminder';
import { EngineSteps } from './EngineSteps';
import { CapabilityStrip } from './CapabilityStrip';
import { MonthBudgetCard } from './MonthBudgetCard';
import { EmptyState } from './ui/empty-state';
import { BasketChatWidget } from './BasketChatWidget';

type Catalog = Map<string, ProductLite>;
const ASSEMBLY_KEY = 'sahaj_assembly_ms';

interface Nudge {
  name: string;
  days: number;
}

/** S1 — pick the household's nearest predicted stockout not in the just-placed order. */
function computeNudge(pantry: PantryState[], catalog: Catalog | null, exclude: Set<string>): Nudge | null {
  let best: Nudge | null = null;
  for (const s of pantry) {
    if (exclude.has(s.sku)) continue;
    if (s.consumption_rate_per_day <= 0) continue;
    if (s.p_stockout_next_cycle <= 0.3) continue;
    const days = Math.max(0, Math.round(s.est_stock_units / s.consumption_rate_per_day));
    if (days > 4) continue;
    const product = catalog?.get(s.sku);
    if (!product) continue;
    if (!best || days < best.days) best = { name: product.name, days };
  }
  return best;
}

export function DraftBasket() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [profile, setProfile] = useState<HouseholdProfile | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [nudge, setNudge] = useState<Nudge | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [assemblyMs, setAssemblyMs] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<SuggestionLine[]>([]);
  const [intelligence, setIntelligence] = useState<IntelligenceReport | null>(null);

  // Split lines into confirmed (channel='add') and suggested (channel='suggest')
  const confirmedLines = useMemo(() =>
    draft?.lines?.filter(line => (line.channel ?? 'add') !== 'suggest') || [],
    [draft?.lines]
  );

  const suggestedLines = useMemo(() =>
    draft?.lines?.filter(line => line.channel === 'suggest') || [],
    [draft?.lines]
  );

  const load = useCallback(async () => {
    try {
      const [products, current, household, ords] = await Promise.all([
        api.getCatalog(),
        api.getDigest(),
        api.getHousehold(),
        api.getOrders(),
      ]);
      setCatalog(new Map(products.map((p) => [p.product_id, p])));
      setDraft(current);
      setProfile(household.profile);
      setOrders(ords);
      if (current) {
        const stored = sessionStorage.getItem(ASSEMBLY_KEY);
        if (stored) setAssemblyMs(Number(stored));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'failed to load');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(null), 2600);
  }, []);

  const run = useCallback(async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'request failed');
    } finally {
      setBusy(false);
    }
  }, []);

  const generate = () => run(async () => {
    setOrder(null);
    setNudge(null);
    const t0 = performance.now();
    const next = await api.generateDigest();
    const ms = Math.round(performance.now() - t0);
    setDraft(next);
    setAssemblyMs(ms);
    sessionStorage.setItem(ASSEMBLY_KEY, String(ms));
  });
  const reorderLast = (orderId: string) => run(async () => {
    setOrder(null);
    setNudge(null);
    setDraft(await api.reorder(orderId));
    setAssemblyMs(null);
  });
  const remove = (id: string) => run(async () => {
    const wasDigest = draft?.mission.source === 'digest';
    
    // Send removal signal for behavioral learning
    if (draft?.household_id) {
      fetch('/api/signal/remove', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          household_id: draft.household_id,
          product_id: id,
          occasion: draft.mission.occasion,
          reason: 'manual_remove',
        }),
      }).catch(err => console.error('Signal failed:', err));
    }
    
    setDraft(await api.removeLine(id));
    if (wasDigest) showToast("Noted — we'll suggest this less often");
  });
  const swap = (lineId: string, swapId: string) => run(async () => {
    // Send substitution signal for behavioral learning
    if (draft?.household_id) {
      const line = draft.lines.find(l => l.product_id === lineId);
      const swapLine = draft.lines.find(l => l.swaps?.some(s => s.product_id === swapId));
      const swapItem = swapLine?.swaps?.find(s => s.product_id === swapId);
      
      if (line && swapItem) {
        // delta_inr is negative for cheaper, positive for premium
        const reason = swapItem.delta_inr < 0
          ? 'cheaper' 
          : swapItem.delta_inr > 0
            ? 'premium' 
            : 'brand_preference';
        
        fetch('/api/signal/substitute', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            household_id: draft.household_id,
            rejected_product_id: lineId,
            chosen_product_id: swapId,
            occasion: draft.mission.occasion,
            reason,
          }),
        }).catch(err => console.error('Signal failed:', err));
      }
    }
    
    setDraft(await api.swap(lineId, swapId));
  });
  const updateQuantity = (productId: string, qty: number) => run(async () => {
    const result = await api.updateQuantity(productId, qty);
    if (result.ok && result.draft) {
      setDraft(result.draft);
    } else {
      // If update fails, reload the draft to stay in sync
      const current = await api.getDigest();
      if (current) setDraft(current);
      throw new Error(result.error || 'Failed to update quantity');
    }
  });
  
  const approveSuggestion = (productId: string) => {
    if (!draft) return;
    // Simply change channel from 'suggest' to 'add' for this line
    const updatedLines = draft.lines?.map(line => 
      line.product_id === productId 
        ? { ...line, channel: 'add' as const }
        : line
    ) || [];
    setDraft({ ...draft, lines: updatedLines });
    showToast('Added to basket');
  };
  
  const dismissSuggestion = (productId: string) => run(async () => {
    await remove(productId);
    showToast('Suggestion dismissed');
  });
  
  const resolveBudget = (budgetInr: number) => run(async () => setDraft(await api.resolveBudget(budgetInr)));
  const confirm = () => run(async () => {
    const placed = await api.confirm();
    setOrder(placed);
    setDraft(null);
    setAssemblyMs(null);
    sessionStorage.removeItem(ASSEMBLY_KEY);
    showToast('Order confirmed');
    // Refresh the pantry + orders, then surface the nearest upcoming need (S1).
    const [household, ords] = await Promise.all([api.getHousehold(), api.getOrders()]);
    setProfile(household.profile);
    setOrders(ords);
    setNudge(computeNudge(household.pantry, catalog, new Set(placed.lines.map((l) => l.product_id))));
  });

  // "Don't forget" — refetch co-purchase suggestions whenever the draft changes.
  useEffect(() => {
    if (!draft || !draft.lines || draft.lines.length === 0) {
      setSuggestions([]);
      return;
    }
    let cancelled = false;
    api
      .getSuggestions()
      .then((res) => {
        if (!cancelled) setSuggestions(res.suggestions);
      })
      .catch(() => {
        if (!cancelled) setSuggestions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [draft]);

  // "Smart picks" — reorder reminders + pack-fit tip. Best-effort: render nothing
  // (intelligence stays null) if the endpoint fails, so the cart never breaks.
  useEffect(() => {
    let cancelled = false;
    api
      .getIntelligence()
      .then((report) => {
        if (!cancelled) setIntelligence(report);
      })
      .catch(() => {
        if (!cancelled) setIntelligence(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const addSuggested = (productId: string, label: string) =>
    run(async () => {
      const res = await api.addItem(productId);
      if (res.ok && res.draft) {
        setDraft(res.draft);
        showToast(`Added ${label}`);
      } else if (res.error) {
        setError(res.error);
      }
    });

  const name = (id: string) => catalog?.get(id)?.name ?? id;
  const price = (id: string) => catalog?.get(id)?.price_inr ?? 0;
  const category = (id: string) => catalog?.get(id)?.category ?? '';
  const unitSize = (id: string) => catalog?.get(id)?.unit_size ?? '';
  const expiry = (id: string): string | null => {
    const p = catalog?.get(id);
    return p && p.perishable && p.expiry_date ? p.expiry_date : null;
  };
  const hasLines = !!draft && !!draft.lines && draft.lines.length > 0;
  const lastOrder = orders.length > 0 ? orders[orders.length - 1] : null;

  // S5 — the household's own recent purchases, not already in the basket.
  const recentProducts = useMemo<ProductLite[]>(() => {
    const seen = new Set<string>();
    const lineIds = new Set(draft?.lines?.map((l) => l.product_id) ?? []);
    const out: ProductLite[] = [];
    for (let i = orders.length - 1; i >= 0 && out.length < 6; i -= 1) {
      const ord = orders[i];
      if (!ord) continue;
      for (const l of ord.lines) {
        if (seen.has(l.product_id) || lineIds.has(l.product_id)) continue;
        seen.add(l.product_id);
        const p = catalog?.get(l.product_id);
        if (p) out.push(p);
        if (out.length >= 6) break;
      }
    }
    return out;
  }, [orders, catalog, draft]);

  // Smart picks — reorder-now items the model flags that aren't already in the
  // draft, plus at most one pack-fit tip. Derived from the intelligence report.
  // De-duplicated against the "Don't forget" strip: a SKU the co-purchase engine
  // already surfaces there is dropped here, so no product shows up twice (the
  // warmer "you usually buy this with…" reasoning wins).
  const reorderReminders = useMemo(() => {
    if (!intelligence) return [];
    const inDraft = new Set(draft?.lines?.map((l) => l.product_id) ?? []);
    const inSuggestions = new Set(suggestions.map((s) => s.product_id));
    return intelligence.reorder
      .filter((r) => r.reorder_now && !inDraft.has(r.product_id) && !inSuggestions.has(r.product_id))
      .slice(0, 3);
  }, [intelligence, draft, suggestions]);

  const packTip = useMemo(() => {
    const first = intelligence?.pack_fit?.[0];
    return first ? { name: first.name, rationale: first.rationale } : null;
  }, [intelligence]);

  const showSmartPicks = hasLines && (reorderReminders.length > 0 || packTip !== null);

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-8">
      {/* LEFT — main content */}
      <section className="flex min-w-0 flex-1 flex-col gap-5 pb-24 lg:pb-0">
        {/* Page header */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="t-h1">Draft basket</h1>
            <p className="mt-1 t-body t-muted">Review, then confirm. Nothing is charged until you do.</p>
          </div>
          <button className="btn-secondary" onClick={generate} disabled={busy}>
            Generate digest
          </button>
        </div>

        {profile && <HouseholdHeader profile={profile} />}

        {error && (
          <div
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive-soft px-4 py-3 text-sm font-medium text-destructive"
          >
            {error}
          </div>
        )}

        {order && (
          <div className="swiss-card border-[color:var(--status-success-border)] bg-success-soft">
            <div className="flex items-center gap-2 text-sm font-medium text-success">
              <span
                className="animate-pop grid h-5 w-5 place-items-center rounded-full"
                style={{ background: 'var(--status-success-text)', color: 'var(--bg-primary)' }}
              >
                <Check className="h-3.5 w-3.5" />
              </span>
              Order confirmed
            </div>
            <div className="mt-1 pl-7 font-mono text-xs text-success/80">
              {order.order_id} · {order.lines.length} item{order.lines.length === 1 ? '' : 's'} ·{' '}
              {rupees(order.totals.payable)} · mock pay
            </div>
            <div className="mt-3 pl-7">
              <FeedbackPrompt />
            </div>
          </div>
        )}

        {nudge && (
          <div className="swiss-card">
            <p className="t-small leading-relaxed">
              <span className="font-medium">Heads up</span> — {nudge.name} likely runs low in{' '}
              {nudge.days <= 0 ? 'a day or less' : `~${nudge.days} ${nudge.days === 1 ? 'day' : 'days'}`}. We&apos;ll add
              it to your next basket.
            </p>
          </div>
        )}

        {/* Empty state — predictive context, the build prompt, the digest ritual */}
        {!draft && (
          <div className="flex flex-col gap-5">
            <TripForecastCard onBuild={generate} buildDisabled={busy} />
            <div className="swiss-card">
              <div className="t-h3">Shopping, inverted</div>
              <p className="mt-2 t-body t-muted leading-relaxed">
                A typical quick-commerce trip is 20–30 minutes of searching and comparing (illustrative). Swift builds
                the basket from your household and what&apos;s running low — you review and confirm in one tap.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button className="btn-primary" onClick={generate} disabled={busy}>
                  Generate today&apos;s digest
                </button>
                {lastOrder && (
                  <button className="btn-secondary" onClick={() => reorderLast(lastOrder.order_id)} disabled={busy}>
                    Reorder last order · {rupees(lastOrder.totals.payable)}
                  </button>
                )}
              </div>
            </div>
            <p className="t-small t-muted">
              Or share an intent on the Intent tab — try &ldquo;Movie night for 6 under ₹800&rdquo;.
            </p>
            <CapabilityStrip />
            <DigestReminder />
          </div>
        )}

        {/* Populated draft */}
        {draft && (
          <div className="flex flex-col gap-5">
            {/* Status row — time-to-cart + source context */}
            <div className="flex flex-wrap items-center gap-2">
              {assemblyMs !== null && (
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium"
                  style={{
                    borderColor: 'var(--status-success-border)',
                    background: 'var(--status-success-bg)',
                    color: 'var(--status-success-text)',
                  }}
                >
                  <Clock className="h-3.5 w-3.5" aria-hidden />
                  Ready in {assemblySeconds(assemblyMs)}
                </span>
              )}
              {draft.mission?.occasion === 'recipe_dynamic' && (
                <span className="t-small t-muted">
                  {draft.mission.source === 'screenshot' ? 'From your reel' : 'For your recipe'} —{' '}
                  {draft.mission.explicit_items?.length || 0} ingredients,{' '}
                  {draft.have_already?.length || 0} already in your pantry, {draft.lines?.length || 0} added.
                </span>
              )}
              {draft.mission?.occasion === 'reorder' && <span className="t-small t-muted">Rebuilt from a past order.</span>}
              {draft.mission?.occasion !== 'recipe_dynamic' &&
                draft.mission?.occasion !== 'digest' &&
                draft.mission?.occasion !== 'reorder' && (
                  <span className="t-small t-muted">
                    {draft.mission?.occasion?.replace(/_/g, ' ')}
                    {draft.mission?.servings ? ` · ${draft.mission.servings} servings` : ''}
                  </span>
                )}
            </div>

            {draft.mission?.constraints?.budget_inr != null && (
              <BudgetBar
                budget={draft.mission.constraints.budget_inr}
                payable={draft.totals?.payable || 0}
                repair={draft.repair}
                onResolve={resolveBudget}
                disabled={busy}
              />
            )}

            <CompletenessBar pct={draft.completeness_pct || 0} />

            {/* Autopilot Suggestions - Items waiting for approval */}
            {suggestedLines.length > 0 && (
              <div className="animate-in fade-in slide-in-from-top-2 duration-500 overflow-hidden rounded-lg border shadow-sm"
                style={{ borderColor: 'var(--border-default)', background: 'var(--card)' }}>
                <div className="flex items-center gap-2 border-b px-4 py-3"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--brand-soft)' }}>
                  <Lightbulb className="h-5 w-5" style={{ color: 'var(--brand)' }} aria-hidden />
                  <span className="font-semibold text-[15px]" style={{ color: 'var(--brand-text)' }}>
                    Suggestions need your approval
                  </span>
                  <span className="ml-auto rounded-full px-2 py-0.5 text-xs font-bold text-white"
                    style={{ background: 'var(--brand)' }}>
                    {suggestedLines.length}
                  </span>
                </div>
                <div className="flex flex-col gap-2 p-3">
                  {suggestedLines.map((line) => (
                    <div key={line.product_id} 
                      className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <ProductImage
                          productId={line.product_id}
                          category={category(line.product_id)}
                          name={name(line.product_id)}
                          size={48}
                          className="shrink-0 rounded-md"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="font-medium text-sm truncate">{name(line.product_id)}</div>
                          <div className="text-xs text-muted-foreground">{line.why}</div>
                          <div className="mt-1 font-mono text-sm font-semibold">{rupees(price(line.product_id))}</div>
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <button
                          onClick={() => approveSuggestion(line.product_id)}
                          disabled={busy}
                          className="rounded-md px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-50"
                          style={{ background: 'var(--brand)', color: '#0F1111' }}
                        >
                          Add to basket
                        </button>
                        <button
                          onClick={() => dismissSuggestion(line.product_id)}
                          disabled={busy}
                          className="rounded-md border border-border bg-card px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* How Swift thinks — name the engine steps with live numbers */}
            <EngineSteps
              draft={draft}
              suggestionCount={suggestions.length}
              budgetRepaired={!!draft.repair}
            />

            {/* Line items */}
            <div className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
              {confirmedLines.length > 0 ? (
                confirmedLines.map((line, i) => (
                  <LineCard
                    key={line.product_id}
                    line={line}
                    name={name}
                    price={price}
                    category={category}
                    unitSize={unitSize}
                    expiry={expiry}
                    divider={i > 0}
                    onRemove={() => remove(line.product_id)}
                    onSwap={(swapId) => swap(line.product_id, swapId)}
                    onUpdateQuantity={(qty) => updateQuantity(line.product_id, qty)}
                    disabled={busy}
                  />
                ))
              ) : (
                <EmptyState
                  icon={<ShoppingCart size={20} aria-hidden />}
                  title="Your basket is empty"
                  subtitle="Add items manually or generate a digest based on your household needs"
                  actions={[
                    <button
                      key="generate"
                      onClick={generate}
                      disabled={busy}
                      className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                    >
                      Generate digest
                    </button>,
                    <Link
                      key="browse"
                      href="/browse"
                      className="rounded-md bg-muted px-4 py-2 text-sm font-medium hover:bg-muted/80"
                    >
                      Browse products
                    </Link>,
                  ]}
                />
              )}
            </div>

            {catalog && <AddItem catalog={catalog} recent={recentProducts} onAdded={setDraft} disabled={busy} />}

            {/* Browse products link */}
            <div className="rounded-lg border border-dashed border-border bg-secondary p-4 text-center">
              <div className="t-small t-muted">Can&apos;t find what you need?</div>
              <Link href="/browse" className="btn-primary mt-2 inline-flex items-center gap-2 no-underline">
                <Search className="h-[15px] w-[15px]" aria-hidden />
                Browse all products
              </Link>
            </div>

            {/* Pantry diff — what was deliberately not bought */}
            {draft.have_already && draft.have_already.length > 0 && (
              <div>
                <div className="swiss-section-label">Already have — not buying</div>
                <ul className="flex flex-col gap-2">
                  {draft.have_already.map((h) => (
                    <li key={h.product_id} className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 flex-1 items-baseline gap-2">
                        <span
                          className="t-body t-muted truncate"
                          style={{ textDecoration: 'line-through', textDecorationColor: 'var(--border-default)' }}
                        >
                          {name(h.product_id)}
                        </span>
                        <span className="shrink-0 t-small t-subtle">{h.note}</span>
                      </div>
                      <button
                        onClick={() => run(async () => {
                          const res = await api.addItem(h.product_id);
                          if (res.ok && res.draft) {
                            setDraft(res.draft);
                            showToast('Added to basket');
                          } else if (res.error) {
                            setError(res.error);
                          }
                        })}
                        disabled={busy}
                        className="shrink-0 rounded-md border border-border bg-background px-2 py-1 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-50"
                      >
                        Add anyway
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Don't-forget co-purchase strip — a clearly-labelled smart suggestion */}
            {suggestions.length > 0 && (
              <div className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
                <div
                  className="flex items-center gap-2 border-b border-border px-4 py-2.5"
                  style={{ background: 'var(--brand-soft)' }}
                >
                  <Sparkles className="h-4 w-4" style={{ color: 'var(--brand)' }} aria-hidden />
                  <span className="t-h3" style={{ color: 'var(--brand-text)' }}>
                    Don&apos;t forget
                  </span>
                  <span className="t-small" style={{ color: 'var(--brand-text)', opacity: 0.8 }}>
                    · smart suggestions from your co-purchase pattern
                  </span>
                </div>
                <div className="flex flex-col">
                  {suggestions.map((s, i) => (
                    <div
                      key={s.product_id}
                      className={`flex items-center justify-between gap-3 px-4 py-2.5 ${i > 0 ? 'border-t border-border' : ''}`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <ProductImage
                          productId={s.product_id}
                          category={category(s.product_id)}
                          name={s.name}
                          size={44}
                          className="shrink-0 rounded-md"
                        />
                        <div className="min-w-0">
                          <div className="t-body truncate font-medium">{s.name}</div>
                          <div className="t-small t-muted truncate">{s.reason}</div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2.5">
                        <span className="font-mono t-small t-muted">{rupees(s.price_inr)}</span>
                        <button className="btn-secondary" onClick={() => addSuggested(s.product_id, s.name)} disabled={busy}>
                          Add
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Smart picks — reorder reminders + a pack-fit tip, from the
                shopping-intelligence model. Distinct from "Don't forget" above. */}
            {showSmartPicks && (
              <div className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
                <div className="flex items-center gap-2 border-b border-border bg-muted px-4 py-2.5">
                  <Gauge className="h-4 w-4 text-foreground" aria-hidden />
                  <span className="t-h3">Smart picks</span>
                  <span className="t-small t-muted">· reorder points &amp; pack-fit</span>
                </div>
                {reorderReminders.length > 0 && (
                  <div className="flex flex-col">
                    {reorderReminders.map((r, i) => (
                      <div
                        key={r.product_id}
                        className={`flex items-center justify-between gap-3 px-4 py-2.5 ${i > 0 ? 'border-t border-border' : ''}`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <ProductImage
                            productId={r.product_id}
                            category={category(r.product_id)}
                            name={r.name}
                            size={44}
                            className="shrink-0 rounded-md"
                          />
                          <div className="min-w-0">
                            <div className="t-body truncate font-medium">{r.name}</div>
                            <div className="t-small truncate text-destructive">running low — reorder</div>
                          </div>
                        </div>
                        <button
                          className="btn-secondary shrink-0"
                          onClick={() => addSuggested(r.product_id, r.name)}
                          disabled={busy}
                        >
                          Add
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {packTip && (
                  <div
                    className={`flex items-start gap-2 px-4 py-2.5 ${reorderReminders.length > 0 ? 'border-t border-border' : ''}`}
                  >
                    <PackageCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
                    <p className="t-small t-muted">
                      Tip: {packTip.rationale}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Itemised totals — shown inline on mobile (summary rail hidden there) */}
            <div className="lg:hidden">
              <TotalsBreakdown draft={draft} />
            </div>
          </div>
        )}

        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="animate-toast fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-md px-3 py-2 text-[13px] text-[color:var(--text-inverse)] shadow-[var(--shadow-md)]"
            style={{ background: 'var(--text-primary)' }}
          >
            {toast}
          </div>
        )}
      </section>

      {/* RIGHT — order summary rail (desktop) */}
      {draft && hasLines && (
        <aside className="hidden w-80 shrink-0 lg:block">
          <div className="sticky top-20">
            <OrderSummary draft={draft} profile={profile} busy={busy} onConfirm={confirm} />
          </div>
        </aside>
      )}

      {/* MOBILE — sticky confirm bar */}
      {draft && hasLines && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 px-4 py-3 backdrop-blur-md lg:hidden">
          <button
            onClick={confirm}
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95 disabled:opacity-60"
          >
            <ShoppingCart className="h-4 w-4" aria-hidden />
            Confirm order · {rupees(draft.totals?.payable || 0)}
          </button>
        </div>
      )}

      {/* Persistent intent chat widget */}
      {hasLines && <BasketChatWidget onBasketUpdate={load} />}
    </div>
  );
}

interface OrderSummaryProps {
  draft: Draft;
  profile: HouseholdProfile | null;
  busy: boolean;
  onConfirm: () => void;
}

function OrderSummary({ draft, profile, busy, onConfirm }: OrderSummaryProps) {
  const t = draft.totals;
  const society = profile?.society_mode ?? false;
  const rows: { label: string; value: number }[] = [
    { label: 'Items', value: t?.items || 0 },
    { label: 'Delivery', value: t?.delivery_fee || 0 },
    { label: 'Handling', value: t?.handling_fee || 0 },
    { label: 'Platform fee', value: t?.platform_fee || 0 },
  ];
  return (
    <div className="swiss-card flex flex-col gap-4 p-5">
      <div className="t-h3">Order summary</div>

      {society && (
        <div
          className="flex items-center gap-2 rounded-md px-3 py-2"
          style={{ background: 'var(--brand-soft)', color: 'var(--brand-text)' }}
        >
          <Users className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="t-small font-medium">₹0 delivery (society)</span>
          <span className="badge badge-sim ml-auto">Simulated</span>
        </div>
      )}

      {profile && (
        <div className="rounded-md border border-border bg-secondary px-3 py-2.5">
          <div className="t-small font-medium">Your household</div>
          <div className="mt-0.5 t-small t-muted">
            {profile.members.length} {profile.members.length === 1 ? 'member' : 'members'}
            {profile.diet.length > 0 && ` · ${profile.diet.join(', ')}`}
            {profile.allergies.length > 0 && ` · avoids ${profile.allergies.join(', ')}`}
          </div>
        </div>
      )}

      <MonthBudgetCard />

      {/* Mission coverage */}
      <div>
        <div className="flex items-center justify-between">
          <span className="t-small t-muted">Mission coverage</span>
          <span className="text-sm font-semibold" style={{ color: 'var(--brand)' }}>
            {draft.completeness_pct || 0}%
          </span>
        </div>
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full transition-[width] duration-300"
            style={{ width: `${draft.completeness_pct || 0}%`, background: 'var(--brand)' }}
          />
        </div>
      </div>

      {/* Itemised totals */}
      <div className="border-t border-border pt-4">
        <dl className="flex flex-col gap-2">
          {rows.map((row) => (
            <div key={row.label} className="flex items-center justify-between">
              <dt className="t-small t-muted">{row.label}</dt>
              <dd className="font-mono text-sm tabular-nums">{rupees(row.value)}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
          <span className="text-[15px] font-semibold">Payable</span>
          <span className="font-mono text-[15px] font-semibold tabular-nums">{rupees(t?.payable || 0)}</span>
        </div>
        <p className="mt-1.5 t-small t-subtle">All fees included · no surprises at checkout.</p>
      </div>

      <button
        onClick={onConfirm}
        disabled={busy}
        className="flex w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95 disabled:opacity-60"
      >
        <ShoppingCart className="h-4 w-4" aria-hidden />
        Confirm order · {rupees(t?.payable || 0)}
      </button>

      <p className="text-center t-small t-subtle">
        Delivery in ~24 min ·{' '}
        <span className="badge badge-sim align-middle">Simulated payment</span>
      </p>
    </div>
  );
}

interface LineCardProps {
  line: CartLine;
  name: (id: string) => string;
  price: (id: string) => number;
  category: (id: string) => string;
  unitSize: (id: string) => string;
  expiry: (id: string) => string | null;
  divider: boolean;
  onRemove: () => void;
  onSwap: (swapId: string) => void;
  onUpdateQuantity: (qty: number) => void;
  disabled: boolean;
}

// `confidence` is a 0–1 score (same scale the engine emits everywhere else),
// so the thresholds are on the 0–1 scale, not 0–100.
function confidenceLabel(c: number): { label: string; color: string } {
  if (c >= 0.8) return { label: 'High confidence', color: 'var(--status-success-text)' };
  if (c >= 0.6) return { label: 'Medium confidence', color: 'var(--status-warning-text)' };
  return { label: 'Low confidence', color: 'var(--status-danger-text)' };
}

/**
 * Source badge configuration for item origin tracking.
 * Maps each source to its display properties (label, color, tooltip).
 */
function getSourceBadge(source?: string): { label: string; color: string; bg: string; tooltip: string } | null {
  if (!source) return null;
  
  const badges: Record<string, { label: string; color: string; bg: string; tooltip: string }> = {
    intent: {
      label: 'From Intent',
      color: '#7C3AED', // Purple
      bg: '#F5F3FF',
      tooltip: 'Added via natural language intent (e.g., "movie night for 6")'
    },
    browse: {
      label: 'From Browse',
      color: '#0891B2', // Cyan
      bg: '#ECFEFF',
      tooltip: 'Manually added by browsing the product catalog'
    },
    ghar: {
      label: 'From Ghar',
      color: '#EA580C', // Orange
      bg: '#FFF7ED',
      tooltip: 'Added from family WhatsApp group chat'
    },
    pantry: {
      label: 'From Pantry',
      color: '#059669', // Green
      bg: '#ECFDF5',
      tooltip: 'Added from your pantry restock suggestions'
    },
    manual: {
      label: 'Added Manually',
      color: '#6B7280', // Gray
      bg: '#F9FAFB',
      tooltip: 'Manually added to basket'
    },
    digest: {
      label: 'From Digest',
      color: '#DC2626', // Red
      bg: '#FEF2F2',
      tooltip: 'Auto-generated from your weekly digest'
    },
  };
  
  return badges[source] || null;
}

function LineCard({
  line,
  name,
  price,
  category,
  unitSize,
  expiry,
  divider,
  onRemove,
  onSwap,
  onUpdateQuantity,
  disabled,
}: LineCardProps) {
  const [expanded, setExpanded] = useState(false);
  const bestBefore = expiry(line.product_id);
  const productPrice = price(line.product_id);
  const conf = confidenceLabel(line.confidence);
  const size = unitSize(line.product_id);

  return (
    <div className={divider ? 'border-t border-border p-4' : 'p-4'}>
      {/* Row 1: thumbnail + name/meta + price */}
      <div className="flex items-start gap-3">
        <ProductImage
          productId={line.product_id}
          category={category(line.product_id)}
          name={name(line.product_id)}
          size={56}
          className="shrink-0 rounded-md"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="t-h3 truncate">{name(line.product_id)}</div>
              {size && <div className="mt-0.5 t-small t-muted">{size}</div>}
            </div>
            <span className="shrink-0 text-base font-semibold tabular-nums">{rupees(productPrice * line.qty)}</span>
          </div>

          {/* Confidence + source + best-before */}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium" style={{ color: conf.color }}>
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: 'currentColor' }} aria-hidden />
              {conf.label}
            </span>
            {line.item_source && (() => {
              const sourceBadge = getSourceBadge(line.item_source);
              return sourceBadge ? (
                <span
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium"
                  style={{ color: sourceBadge.color, background: sourceBadge.bg }}
                  title={sourceBadge.tooltip}
                >
                  {sourceBadge.label}
                </span>
              ) : null;
            })()}
            {bestBefore && <span className="t-small t-muted">· Best before {formatBestBefore(bestBefore)}</span>}
          </div>
        </div>
      </div>

      {/* Row 2: quantity stepper + remove */}
      <div className="mt-3 flex items-center gap-3">
        <div className="inline-flex items-center rounded-md border border-border">
          <button
            onClick={() => onUpdateQuantity(Math.max(1, line.qty - 1))}
            disabled={disabled || line.qty <= 1}
            className="grid h-8 w-8 place-items-center rounded-l-md text-foreground transition-colors hover:bg-muted disabled:opacity-40"
            aria-label="Decrease quantity"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="grid h-8 w-9 place-items-center border-x border-border text-sm font-medium tabular-nums">
            {line.qty}
          </span>
          <button
            onClick={() => onUpdateQuantity(line.qty + 1)}
            disabled={disabled}
            className="grid h-8 w-8 place-items-center rounded-r-md text-foreground transition-colors hover:bg-muted disabled:opacity-40"
            aria-label="Increase quantity"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
        <button
          onClick={onRemove}
          disabled={disabled}
          className="text-xs text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline disabled:opacity-50"
        >
          Remove
        </button>
      </div>

      {/* Row 3: status pills */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        <span className="badge badge-warning">
          <Clock className="h-3 w-3" aria-hidden />
          10 minutes
        </span>
        {line.checks?.in_stock && <CheckPill label="In stock" />}
        {line.checks?.allergy_safe && (
          <span
            className="badge badge-success cursor-help"
            title="Dual-gated: allergens are filtered at retrieval AND re-checked in the final basket."
          >
            <ShieldCheck className="h-3 w-3" aria-hidden />
            Allergy-safe
          </span>
        )}
        {line.checks?.fresh && <CheckPill label="Fresh" />}
      </div>

      {/* Reasoning — the line's real "why", behind a clear affordance */}
      {line.why && (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="inline-flex items-center gap-1 rounded text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <Sparkles className="h-3 w-3" aria-hidden />
            Reasoning
            <ChevronDown
              className={`h-3 w-3 transition-transform ${expanded ? 'rotate-180' : ''}`}
              aria-hidden
            />
          </button>
          <span
            className={`mt-1.5 t-body t-muted ${expanded ? 'block' : 'line-clamp-2'}`}
            style={{ lineHeight: 1.5 }}
          >
            {line.why}
          </span>
        </div>
      )}

      {/* Swap chips */}
      {line.swaps && Array.isArray(line.swaps) && line.swaps.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {line.swaps.map((s) => (
            <button
              key={s.product_id}
              onClick={() => onSwap(s.product_id)}
              disabled={disabled}
              className="rounded-md border border-border bg-secondary px-2.5 py-1 text-xs text-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >
              {swapAxisLabel(s.axis)} {s.delta_inr >= 0 ? '+' : '−'}₹{Math.abs(s.delta_inr)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function CheckPill({ label }: { label: string }) {
  return (
    <span className="badge badge-success">
      <Check className="h-3 w-3" aria-hidden />
      {label}
    </span>
  );
}

function TotalsBreakdown({ draft }: { draft: Draft }) {
  const t = draft.totals;
  if (!t) return null; // Safe guard against undefined totals
  
  const row = (label: string, value: number, strong = false) => (
    <div className="flex items-center justify-between py-0.5">
      <span className={strong ? 't-body' : 't-small t-muted'}>{label}</span>
      <span className={`font-mono tabular-nums ${strong ? 't-body font-medium' : 't-small'}`}>{rupees(value)}</span>
    </div>
  );
  return (
    <div className="swiss-card p-4">
      <div className="swiss-section-label">All-in price</div>
      {row('Items', t.items)}
      {row('Delivery', t.delivery_fee)}
      {row('Handling', t.handling_fee)}
      {row('Platform fee', t.platform_fee)}
      <div className="swiss-divider my-2" />
      {row('Payable', t.payable, true)}
    </div>
  );
}
