'use client';

// Screen 1 — the draft basket review. Every line shows its real reason,
// confidence, and self-checks; the pantry-diff "already have" section shows
// what was deliberately NOT bought; fees are itemised; Confirm is a single
// thumb-reachable tap. Never auto-charges: an order is created only by Confirm.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Clock } from 'lucide-react';
import { api, type ProductLite } from '@/lib/client';
import { assemblySeconds, formatBestBefore, rupees, swapAxisLabel } from '@/lib/format';
import type { CartLine, DraftBasket as Draft, HouseholdProfile, Order, PantryState } from '@/core/types';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CheckBadges, CompletenessBar, ConfidenceChip, SourceTag, WarnBanner } from './chips';
import { BudgetBar } from './BudgetBar';
import { AddItem } from './AddItem';
import { HouseholdHeader } from './HouseholdHeader';
import { FeedbackPrompt } from './FeedbackPrompt';
import { EmptyState } from './ui/empty-state';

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
  const [pantry, setPantry] = useState<PantryState[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [nudge, setNudge] = useState<Nudge | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [assemblyMs, setAssemblyMs] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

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
      setPantry(household.pantry);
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
    setDraft(await api.removeLine(id));
    if (wasDigest) showToast("Noted — we'll suggest this less often");
  });
  const swap = (lineId: string, swapId: string) => run(async () => setDraft(await api.swap(lineId, swapId)));
  const updateQuantity = (productId: string, qty: number) => run(async () => {
    const result = await api.updateQuantity(productId, qty);
    if (result.ok && result.draft) {
      setDraft(result.draft);
    }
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
    setPantry(household.pantry);
    setOrders(ords);
    setNudge(computeNudge(household.pantry, catalog, new Set(placed.lines.map((l) => l.product_id))));
  });

  const name = (id: string) => catalog?.get(id)?.name ?? id;
  const price = (id: string) => catalog?.get(id)?.price_inr ?? 0;
  const expiry = (id: string): string | null => {
    const p = catalog?.get(id);
    return p && p.perishable && p.expiry_date ? p.expiry_date : null;
  };
  const hasLines = !!draft && !!draft.lines && draft.lines.length > 0;
  const lastOrder = orders.length > 0 ? orders[orders.length - 1] : null;

  // S5 — the household's own recent purchases, not already in the basket.
  const recentProducts = useMemo<ProductLite[]>(() => {
    const seen = new Set<string>();
    const lineIds = new Set(draft?.lines.map((l) => l.product_id) ?? []);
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

  return (
    <section className="space-y-6 pb-24">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Draft basket</h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Review, then confirm. Nothing is charged until you do.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={generate} disabled={busy}>
          Generate digest
        </Button>
      </div>

      {profile && <HouseholdHeader profile={profile} />}

      {error && (
        <div role="alert" className="rounded-md border border-destructive/30 bg-destructive-soft px-3 py-2 text-sm text-destructive">
          {error}
        </div>
      )}

      {order && (
        <Card className="border-success/30 bg-success-soft p-4">
          <div className="flex items-center gap-2 text-sm font-medium text-success">
            <span className="animate-pop inline-flex h-5 w-5 items-center justify-center rounded-full bg-success text-background">
              <Check className="h-3.5 w-3.5" />
            </span>
            Order confirmed
          </div>
          <div className="mt-1 pl-7 text-xs text-muted-foreground tabular-nums">
            {order.order_id} · {order.lines.length} item{order.lines.length === 1 ? '' : 's'} · {rupees(order.totals.payable)} · mock pay
          </div>
          <div className="mt-3 pl-7">
            <FeedbackPrompt />
          </div>
        </Card>
      )}

      {nudge && (
        <Card className="p-3">
          <div className="text-xs leading-relaxed">
            <span className="font-medium">Heads up</span> — {nudge.name} likely runs low in{' '}
            {nudge.days <= 0 ? 'a day or less' : `~${nudge.days} ${nudge.days === 1 ? 'day' : 'days'}`}.
            We&apos;ll add it to your next basket.
          </div>
        </Card>
      )}

      {!draft && (
        <div className="space-y-4">
          <Card className="p-4">
            <div className="text-sm font-medium">Shopping, inverted</div>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              A typical quick-commerce trip is 20–30 minutes of searching and comparing
              (illustrative). Sahaj builds the basket from your household and what&apos;s running
              low — you review and confirm in one tap.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" onClick={generate} disabled={busy}>
                Generate today&apos;s digest
              </Button>
              {lastOrder && (
                <Button variant="outline" size="sm" onClick={() => reorderLast(lastOrder.order_id)} disabled={busy}>
                  Reorder last order · {rupees(lastOrder.totals.payable)}
                </Button>
              )}
            </div>
          </Card>
          <p className="text-xs text-muted-foreground">
            Or share an intent on the Intent tab — try &ldquo;Movie night for 6 under ₹800&rdquo;.
          </p>
        </div>
      )}

      {draft && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            {assemblyMs !== null && (
              <Badge variant="muted" className="gap-1">
                <Clock className="h-3 w-3" />
                Ready in {assemblySeconds(assemblyMs)}
              </Badge>
            )}
            {draft.mission.occasion === 'recipe_dynamic' && (
              <span className="text-xs text-muted-foreground">
                From your reel — {draft.mission.explicit_items.length} ingredients,{' '}
                {draft.have_already.length} already in your pantry, {draft.lines.length} added.
              </span>
            )}
            {draft.mission.occasion === 'reorder' && (
              <span className="text-xs text-muted-foreground">Rebuilt from a past order.</span>
            )}
            {draft.mission.occasion !== 'recipe_dynamic' &&
              draft.mission.occasion !== 'digest' &&
              draft.mission.occasion !== 'reorder' && (
                <span className="text-xs text-muted-foreground">
                  {draft.mission.occasion.replace(/_/g, ' ')}
                  {draft.mission.servings ? ` · ${draft.mission.servings} servings` : ''}
                </span>
              )}
          </div>

          {draft.mission.constraints.budget_inr != null && (
            <BudgetBar
              budget={draft.mission.constraints.budget_inr}
              payable={draft.totals.payable}
              repair={draft.repair}
              onResolve={resolveBudget}
              disabled={busy}
            />
          )}

          <CompletenessBar pct={draft.completeness_pct} />

          <div className="space-y-2.5">
            {draft.lines.map((line) => (
              <LineCard
                key={line.product_id}
                line={line}
                name={name}
                price={price}
                expiry={expiry}
                onRemove={() => remove(line.product_id)}
                onSwap={(swapId) => swap(line.product_id, swapId)}
                onUpdateQuantity={(qty) => updateQuantity(line.product_id, qty)}
                disabled={busy}
              />
            ))}
            {draft.lines.length === 0 && (
              <EmptyState
                icon="🛒"
                title="Your basket is empty"
                subtitle="Add items manually or generate a digest based on your household needs"
                actions={[
                  <button
                    key="generate"
                    onClick={generate}
                    disabled={busy}
                    className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                  >
                    Generate Digest
                  </button>,
                  <a
                    key="browse"
                    href="/browse"
                    className="rounded-md bg-muted px-4 py-2 text-sm font-medium hover:bg-muted/80"
                  >
                    Browse Products
                  </a>
                ]}
              />
            )}
          </div>

          {catalog && <AddItem catalog={catalog} recent={recentProducts} onAdded={setDraft} disabled={busy} />}

          {/* Browse Products Link */}
          <div className="rounded-lg border border-dashed border-border bg-muted/30 p-4 text-center">
            <div className="text-sm text-muted-foreground mb-2">
              Can't find what you need?
            </div>
            <a
              href="/browse"
              className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              🔍 Browse 2000+ Products
            </a>
          </div>

          {draft.have_already.length > 0 && (
            <div>
              <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Already have — not buying
              </div>
              <ul className="space-y-1.5">
                {draft.have_already.map((h) => (
                  <li key={h.product_id} className="flex items-baseline justify-between gap-2 text-sm text-muted-foreground">
                    <span className="truncate line-through decoration-border">{name(h.product_id)}</span>
                    <span className="shrink-0 text-xs">{h.note}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <TotalsBreakdown draft={draft} />
        </div>
      )}

      {hasLines && (
        <div className="sticky bottom-0 z-20 -mx-5 border-t border-border bg-background/95 px-5 py-3 backdrop-blur-sm">
          <Button className="w-full" size="lg" onClick={confirm} disabled={busy}>
            Confirm order · {rupees(draft.totals.payable)}
          </Button>
        </div>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="animate-toast fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground shadow-md"
        >
          {toast}
        </div>
      )}
    </section>
  );
}

interface LineCardProps {
  line: CartLine;
  name: (id: string) => string;
  price: (id: string) => number;
  expiry: (id: string) => string | null;
  onRemove: () => void;
  onSwap: (swapId: string) => void;
  onUpdateQuantity: (qty: number) => void;
  disabled: boolean;
}

function LineCard({ line, name, price, expiry, onRemove, onSwap, onUpdateQuantity, disabled }: LineCardProps) {
  const [expanded, setExpanded] = useState(false);
  const bestBefore = expiry(line.product_id);
  return (
    <Card className="p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-baseline gap-1.5">
            <span className="truncate text-sm font-medium">{name(line.product_id)}</span>
          </div>
          <div className="flex items-center gap-2 mt-1">
            <button
              onClick={() => onUpdateQuantity(Math.max(1, line.qty - 1))}
              disabled={disabled || line.qty <= 1}
              className="h-6 w-6 rounded border border-border flex items-center justify-center hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed"
              aria-label="Decrease quantity"
            >
              −
            </button>
            <span className="text-sm font-medium tabular-nums min-w-[2ch] text-center">{line.qty}</span>
            <button
              onClick={() => onUpdateQuantity(line.qty + 1)}
              disabled={disabled}
              className="h-6 w-6 rounded border border-border flex items-center justify-center hover:bg-muted disabled:opacity-50"
              aria-label="Increase quantity"
            >
              +
            </button>
          </div>
          <div className="text-xs text-green-600 font-medium mt-0.5">
            🚀 Delivery in 10 minutes
          </div>
          {bestBefore && (
            <div className="mt-0.5 text-[11px] text-muted-foreground">Best before {formatBestBefore(bestBefore)}</div>
          )}
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <ConfidenceChip value={line.confidence} />
            {line.source_tag && <SourceTag tag={line.source_tag} />}
            {line.channel === 'suggest' && <Badge variant="muted">Add?</Badge>}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className="text-sm font-medium tabular-nums">{rupees(price(line.product_id) * line.qty)}</span>
          <button
            onClick={onRemove}
            disabled={disabled}
            className="rounded text-xs text-muted-foreground transition-colors hover:text-destructive focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
          >
            Remove
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="mt-2.5 block w-full rounded text-left text-xs leading-relaxed text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      >
        <span className={expanded ? '' : 'line-clamp-1'}>{line.why}</span>
      </button>

      {line.warn && (
        <div className="mt-2.5">
          <WarnBanner reason={line.warn.reason} />
        </div>
      )}

      <div className="mt-2.5">
        <CheckBadges checks={line.checks} />
      </div>

      {line.swaps.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {line.swaps.map((s) => (
            <button
              key={s.product_id}
              onClick={() => onSwap(s.product_id)}
              disabled={disabled}
              title={name(s.product_id)}
              className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:border-ring hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
            >
              <span>{swapAxisLabel(s.axis)}</span>
              <span className="tabular-nums">
                {s.delta_inr >= 0 ? '+' : '−'}
                {rupees(Math.abs(s.delta_inr))}
              </span>
            </button>
          ))}
        </div>
      )}
    </Card>
  );
}

function TotalsBreakdown({ draft }: { draft: Draft }) {
  const t = draft.totals;
  const row = (label: string, value: number, strong = false) => (
    <div className={`flex justify-between text-sm ${strong ? 'font-medium' : ''}`}>
      <span className={strong ? '' : 'text-muted-foreground'}>{label}</span>
      <span className="tabular-nums">{rupees(value)}</span>
    </div>
  );
  return (
    <div className="space-y-1.5 rounded-lg border border-border p-3.5">
      <div className="mb-0.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        All-in price
      </div>
      {row('Items', t.items)}
      {row('Delivery', t.delivery_fee)}
      {row('Handling', t.handling_fee)}
      {row('Platform fee', t.platform_fee)}
      <div className="my-1 h-px bg-border" />
      {row('Payable', t.payable, true)}
    </div>
  );
}
