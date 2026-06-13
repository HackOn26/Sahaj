'use client';

// Screen 1 — the draft basket review. Every line shows its real reason,
// confidence, and self-checks; the pantry-diff "already have" section shows
// what was deliberately NOT bought; fees are itemised; Confirm is a single
// thumb-reachable tap. Never auto-charges: an order is created only by Confirm.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check } from 'lucide-react';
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
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    const checkDesktop = () => setIsDesktop(window.innerWidth >= 1024);
    checkDesktop();
    window.addEventListener('resize', checkDesktop);
    return () => window.removeEventListener('resize', checkDesktop);
  }, []);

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

  return (
    <div style={{
      width: '100%',
      background: '#EAEDED',
      minHeight: 'calc(100vh - 56px)',
    }}>
      <div style={{
        maxWidth: '1400px',
        margin: '0 auto',
        padding: '16px 20px',
      }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: isDesktop ? '1fr 420px' : '1fr',
          gap: '20px',
        }}>
          {/* Left: main content */}
          <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <div>
        <h1 style={{
          fontSize: '24px',
          fontWeight: '400',
          color: '#0F1111',
          marginBottom: '4px',
        }}>
          Draft basket
        </h1>
        <p style={{
          fontSize: '14px',
          color: '#565959',
          marginBottom: '20px',
        }}>
          Review, then confirm. Nothing is charged until you do.
        </p>
        <button className="btn-secondary" onClick={generate} disabled={busy}>
          Generate digest
        </button>
      </div>

      {profile && <HouseholdHeader profile={profile} />}

      {error && (
        <div role="alert" style={{
          padding: '12px 16px',
          background: '#FEF2F2',
          borderLeft: '3px solid #CC0C39',
          borderRadius: '6px',
          fontSize: '14px',
          color: '#CC0C39',
        }}>
          {error}
        </div>
      )}

      {order && (
        <div style={{
          padding: 'var(--space-4)',
          background: 'var(--status-success-bg)',
          border: `1px solid var(--status-success-border)`,
          borderRadius: 'var(--radius-lg)',
        }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-2)',
            fontSize: '14px',
            fontWeight: '500',
            color: 'var(--status-success-text)',
          }}>
            <span className="animate-pop" style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '20px',
              height: '20px',
              borderRadius: '50%',
              background: 'var(--status-success-text)',
              color: 'var(--bg-primary)',
            }}>
              <Check style={{ width: '14px', height: '14px' }} />
            </span>
            Order confirmed
          </div>
          <div className="t-small" style={{
            marginTop: 'var(--space-1)',
            paddingLeft: '28px',
            color: 'var(--status-success-text)',
            opacity: 0.8,
            fontFamily: 'var(--font-mono)',
          }}>
            {order.order_id} · {order.lines.length} item{order.lines.length === 1 ? '' : 's'} · {rupees(order.totals.payable)} · mock pay
          </div>
          <div style={{ marginTop: 'var(--space-3)', paddingLeft: '28px' }}>
            <FeedbackPrompt />
          </div>
        </div>
      )}

      {nudge && (
        <div className="swiss-card" style={{ padding: 'var(--space-3)' }}>
          <div className="t-small" style={{ lineHeight: '1.6' }}>
            <span style={{ fontWeight: '500' }}>Heads up</span> — {nudge.name} likely runs low in{' '}
            {nudge.days <= 0 ? 'a day or less' : `~${nudge.days} ${nudge.days === 1 ? 'day' : 'days'}`}.
            We&apos;ll add it to your next basket.
          </div>
        </div>
      )}

      {!draft && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <div className="swiss-card">
            <div className="t-body" style={{ fontWeight: '500' }}>Shopping, inverted</div>
            <p className="t-small t-muted" style={{ marginTop: 'var(--space-2)', lineHeight: '1.6' }}>
              A typical quick-commerce trip is 20–30 minutes of searching and comparing
              (illustrative). Sahaj builds the basket from your household and what&apos;s running
              low — you review and confirm in one tap.
            </p>
            <div style={{ marginTop: 'var(--space-3)', display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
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
        </div>
      )}

      {draft && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
            {assemblyMs !== null && (
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: '#FFFFFF',
                border: '1px solid #E7E7E7',
                borderRadius: '20px',
                padding: '4px 12px',
                fontSize: '13px',
                color: '#067D62',
                fontWeight: '500',
              }}>
                ⚡ Ready in {assemblySeconds(assemblyMs)}
              </div>
            )}
            {draft.mission?.occasion === 'recipe_dynamic' && (
              <span className="t-small t-muted">
                From your reel — {draft.mission.explicit_items?.length || 0} ingredients,{' '}
                {draft.have_already?.length || 0} already in your pantry, {draft.lines?.length || 0} added.
              </span>
            )}
            {draft.mission?.occasion === 'reorder' && (
              <span className="t-small t-muted">Rebuilt from a past order.</span>
            )}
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

          <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
            {draft.lines && draft.lines.map((line) => (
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
            {draft.lines && draft.lines.length === 0 && (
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
          <div style={{
            borderRadius: 'var(--radius-lg)',
            border: `1px dashed var(--border-default)`,
            background: 'var(--bg-secondary)',
            padding: 'var(--space-4)',
            textAlign: 'center',
          }}>
            <div className="t-small t-muted" style={{ marginBottom: 'var(--space-2)' }}>
              Can't find what you need?
            </div>
            <a
              href="/browse"
              className="btn-primary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 'var(--space-2)',
                textDecoration: 'none',
              }}
            >
              🔍 Browse 2000+ Products
            </a>
          </div>

          {draft.have_already && draft.have_already.length > 0 && (
            <div>
              <div className="swiss-section-label">Already have — not buying</div>
              <ul style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                {draft.have_already.map((h) => (
                  <li key={h.product_id} style={{
                    display: 'flex',
                    alignItems: 'baseline',
                    justifyContent: 'space-between',
                    gap: 'var(--space-2)',
                  }}>
                    <span className="t-body t-muted" style={{
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      textDecoration: 'line-through',
                      textDecorationColor: 'var(--border-default)',
                    }}>
                      {name(h.product_id)}
                    </span>
                    <span className="t-small" style={{ flexShrink: 0, color: 'var(--text-tertiary)' }}>
                      {h.note}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <TotalsBreakdown draft={draft} />
        </div>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="animate-toast"
          style={{
            position: 'fixed',
            bottom: '96px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 50,
            borderRadius: 'var(--radius-md)',
            background: 'var(--text-primary)',
            padding: 'var(--space-2) var(--space-3)',
            fontSize: '13px',
            color: 'var(--text-inverse)',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
          }}
        >
          {toast}
        </div>
      )}
    </section>

    {/* Right: Summary Panel */}
    {draft && hasLines && isDesktop && (
      <aside style={{
        position: 'sticky',
        top: '72px',
        height: 'fit-content',
        background: '#FFFFFF',
        border: '1px solid #E7E7E7',
        borderRadius: '8px',
        padding: '20px',
        margin: '16px 0',
      }}>
        {/* Household context */}
        {profile && (
          <div style={{
            background: '#F0F9FF',
            border: '1px solid #BAE6FD',
            borderRadius: '6px',
            padding: '10px 12px',
            marginBottom: '16px',
          }}>
            <div style={{
              fontSize: '12px',
              fontWeight: '500',
              color: '#0C4A6E',
              marginBottom: '4px',
            }}>
              Your household
            </div>
            <div style={{ fontSize: '12px', color: '#075985' }}>
              {profile.members.length} members
              {profile.diet && profile.diet.length > 0 && ` · ${profile.diet.join(', ')}`}
              {profile.allergies && profile.allergies.length > 0 && ` · avoids ${profile.allergies.join(', ')}`}
            </div>
          </div>
        )}

        {/* Mission coverage */}
        <div style={{ marginBottom: '16px' }}>
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            marginBottom: '6px',
          }}>
            <span style={{ fontSize: '13px', color: '#0F1111' }}>
              Mission coverage
            </span>
            <span style={{
              fontSize: '13px',
              fontWeight: '600',
              color: '#067D62',
            }}>
              {draft.completeness_pct || 0}%
            </span>
          </div>
          <div style={{
            height: '4px',
            background: '#E7E7E7',
            borderRadius: '2px',
            overflow: 'hidden',
          }}>
            <div style={{
              height: '100%',
              width: `${draft.completeness_pct || 0}%`,
              background: '#067D62',
              borderRadius: '2px',
              transition: 'width 0.3s',
            }} />
          </div>
        </div>

        {/* Price breakdown */}
        <div style={{
          borderTop: '1px solid #E7E7E7',
          paddingTop: '16px',
          marginBottom: '16px',
        }}>
          {[
            { label: 'Items', value: `₹${draft.totals?.items || 0}` },
            { label: 'Delivery', value: `₹${draft.totals?.delivery_fee || 0}` },
            { label: 'Handling', value: `₹${draft.totals?.handling_fee || 0}` },
          ].map(row => (
            <div key={row.label} style={{
              display: 'flex',
              justifyContent: 'space-between',
              marginBottom: '6px',
            }}>
              <span style={{ fontSize: '14px', color: '#565959' }}>{row.label}</span>
              <span style={{ fontSize: '14px', color: '#0F1111' }}>{row.value}</span>
            </div>
          ))}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            borderTop: '1px solid #E7E7E7',
            paddingTop: '10px',
            marginTop: '4px',
          }}>
            <span style={{ fontSize: '16px', fontWeight: '700', color: '#0F1111' }}>
              Order total
            </span>
            <span style={{ fontSize: '16px', fontWeight: '700', color: '#0F1111' }}>
              ₹{draft.totals?.payable || 0}
            </span>
          </div>
          <div style={{ fontSize: '12px', color: '#565959', marginTop: '4px' }}>
            All fees included · No surprises
          </div>
        </div>

        {/* CTA */}
        <button
          onClick={confirm}
          disabled={busy}
          style={{
            width: '100%',
            background: '#FF9900',
            color: '#0F1111',
            border: '1px solid #FFA41C',
            borderRadius: '8px',
            padding: '12px',
            fontSize: '15px',
            fontWeight: '600',
            cursor: busy ? 'not-allowed' : 'pointer',
            transition: 'background 0.15s',
            opacity: busy ? 0.6 : 1,
          }}
          onMouseEnter={e => !busy && (e.currentTarget.style.background = '#FA8900')}
          onMouseLeave={e => !busy && (e.currentTarget.style.background = '#FF9900')}
        >
          Confirm order · ₹{draft.totals?.payable || 0}
        </button>

        {/* Trust line */}
        <div style={{
          fontSize: '12px',
          color: '#565959',
          textAlign: 'center',
          marginTop: '10px',
        }}>
          Delivery in ~24 min · Assured by Sahaj
        </div>
      </aside>
    )}
  </div>
</div>
</div>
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
  const productPrice = price(line.product_id);
  
  return (
    <div style={{
      background: '#FFFFFF',
      border: '1px solid #E7E7E7',
      borderRadius: '8px',
      padding: '16px',
      marginBottom: '12px',
    }}>
      {/* Row 1: Name + Price */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: '4px',
      }}>
        <span style={{
          fontSize: '16px',
          fontWeight: '500',
          color: '#0F1111',
          flex: 1,
          paddingRight: '16px',
        }}>
          {name(line.product_id)}
        </span>
        <span style={{
          fontSize: '18px',
          fontWeight: '700',
          color: '#0F1111',
          fontVariantNumeric: 'tabular-nums',
          flexShrink: 0,
        }}>
          ₹{productPrice * line.qty}
        </span>
      </div>

      {/* Row 2: Confidence dot */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        marginBottom: '10px',
      }}>
        <span style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          fontSize: '13px',
          color: line.confidence >= 80
            ? '#067D62'
            : line.confidence >= 60
            ? '#B7791F'
            : '#CC0C39',
          fontWeight: '500',
        }}>
          <span style={{
            width: '6px',
            height: '6px',
            borderRadius: '50%',
            background: 'currentColor',
            display: 'inline-block',
          }} />
          {line.confidence >= 80 ? 'High' : line.confidence >= 60 ? 'Medium' : 'Low'} confidence
        </span>
        {bestBefore && (
          <span style={{ fontSize: '12px', color: '#565959' }}>
            · Best before {formatBestBefore(bestBefore)}
          </span>
        )}
      </div>

      {/* Row 3: Quantity stepper */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0',
        marginBottom: '12px',
      }}>
        <button
          onClick={() => onUpdateQuantity(Math.max(1, line.qty - 1))}
          disabled={disabled || line.qty <= 1}
          style={{
            width: '32px',
            height: '32px',
            border: '1px solid #D5D9D9',
            borderRadius: '4px 0 0 4px',
            background: '#F0F2F2',
            fontSize: '18px',
            cursor: disabled || line.qty <= 1 ? 'not-allowed' : 'pointer',
            color: '#0F1111',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            opacity: disabled || line.qty <= 1 ? 0.4 : 1,
          }}
          aria-label="Decrease quantity"
        >−</button>
        <div style={{
          width: '44px',
          height: '32px',
          border: '1px solid #D5D9D9',
          borderLeft: 'none',
          borderRight: 'none',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '14px',
          fontWeight: '500',
          background: '#FFFFFF',
        }}>
          {line.qty}
        </div>
        <button
          onClick={() => onUpdateQuantity(line.qty + 1)}
          disabled={disabled}
          style={{
            width: '32px',
            height: '32px',
            border: '1px solid #D5D9D9',
            borderRadius: '0 4px 4px 0',
            background: '#F0F2F2',
            fontSize: '18px',
            cursor: disabled ? 'not-allowed' : 'pointer',
            color: '#0F1111',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            opacity: disabled ? 0.4 : 1,
          }}
          aria-label="Increase quantity"
        >+</button>

        <button
          onClick={onRemove}
          disabled={disabled}
          style={{
            marginLeft: '12px',
            background: 'none',
            border: 'none',
            color: '#007185',
            fontSize: '13px',
            cursor: disabled ? 'not-allowed' : 'pointer',
            padding: '0',
            textDecoration: 'underline',
          }}
        >
          Remove
        </button>
      </div>

      {/* Row 4: Status pills */}
      <div style={{
        display: 'flex',
        gap: '6px',
        flexWrap: 'wrap',
        marginBottom: '10px',
      }}>
        <span style={{
          background: '#FFF8F0',
          color: '#B7791F',
          border: '1px solid #FAC775',
          borderRadius: '3px',
          padding: '2px 8px',
          fontSize: '13px',
          fontWeight: '500',
        }}>
          ⚡ 10 minutes
        </span>
        {line.checks?.in_stock && (
          <span style={{
            background: '#F0FAF4',
            color: '#067D62',
            border: '1px solid #B8E8CC',
            borderRadius: '3px',
            padding: '2px 8px',
            fontSize: '13px',
            fontWeight: '500',
          }}>
            ✓ In stock
          </span>
        )}
        {line.checks?.allergy_safe && (
          <span style={{
            background: '#F0FAF4',
            color: '#067D62',
            border: '1px solid #B8E8CC',
            borderRadius: '3px',
            padding: '2px 8px',
            fontSize: '13px',
            fontWeight: '500',
          }}>
            ✓ Allergy-safe
          </span>
        )}
        {line.checks?.fresh && (
          <span style={{
            background: '#F0FAF4',
            color: '#067D62',
            border: '1px solid #B8E8CC',
            borderRadius: '3px',
            padding: '2px 8px',
            fontSize: '13px',
            fontWeight: '500',
          }}>
            ✓ Fresh
          </span>
        )}
      </div>

      {/* Why text */}
      {line.why && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          style={{
            marginTop: '10px',
            display: 'block',
            width: '100%',
            textAlign: 'left',
            lineHeight: '1.5',
            background: 'none',
            border: 'none',
            padding: 0,
            cursor: 'pointer',
            fontSize: '14px',
            color: '#565959',
          }}
        >
          <span style={{ display: expanded ? 'block' : '-webkit-box', WebkitLineClamp: expanded ? 'unset' : 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
            {line.why}
          </span>
        </button>
      )}

      {/* Row 5: Swap chips */}
      {line.swaps && Array.isArray(line.swaps) && line.swaps.length > 0 && (
        <div style={{ display: 'flex', gap: '6px', marginTop: '12px' }}>
          {line.swaps.map((s) => (
            <button
              key={s.product_id}
              onClick={() => onSwap(s.product_id)}
              disabled={disabled}
              style={{
                background: '#F0F2F2',
                border: '1px solid #D5D9D9',
                borderRadius: '4px',
                padding: '4px 10px',
                fontSize: '13px',
                color: '#0F1111',
                cursor: disabled ? 'not-allowed' : 'pointer',
              }}
            >
              {swapAxisLabel(s.axis)} {s.delta_inr >= 0 ? '+' : '−'}₹{Math.abs(s.delta_inr)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function TotalsBreakdown({ draft }: { draft: Draft }) {
  const t = draft.totals;
  const row = (label: string, value: number, strong = false) => (
    <div style={{
      display: 'flex',
      justifyContent: 'space-between',
      padding: '3px 0',
    }}>
      <span className={strong ? 't-body' : 't-small t-muted'}>{label}</span>
      <span className={strong ? 't-body' : 't-small'} style={{
        fontFamily: 'var(--font-mono)',
        fontWeight: strong ? '500' : '400',
      }}>
        {rupees(value)}
      </span>
    </div>
  );
  return (
    <div className="swiss-card" style={{ padding: 'var(--space-4)' }}>
      <div className="swiss-section-label">All-in price</div>
      {row('Items', t.items)}
      {row('Delivery', t.delivery_fee)}
      {row('Handling', t.handling_fee)}
      {row('Platform fee', t.platform_fee)}
      <div className="swiss-divider" style={{ margin: 'var(--space-2) 0' }} />
      {row('Payable', t.payable, true)}
    </div>
  );
}
