'use client';

// Screen 1 — the draft basket review. Lines with confidence, why-strings,
// checks, swaps, the "already have" section, all-fees total, and Confirm.
// Never auto-charges: an order is created only by the explicit Confirm button.
import { useCallback, useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { api, type ProductLite } from '@/lib/client';
import { rupees } from '@/lib/format';
import type { CartLine, DraftBasket as Draft, Order } from '@/core/types';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CheckBadges, CompletenessBar, ConfidenceChip, SourceTag, WarnBanner } from './chips';

type Catalog = Map<string, ProductLite>;

export function DraftBasket() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [products, current] = await Promise.all([api.getCatalog(), api.getDigest()]);
      setCatalog(new Map(products.map((p) => [p.product_id, p])));
      setDraft(current);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'failed to load');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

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
    setDraft(await api.generateDigest());
  });
  const remove = (id: string) => run(async () => setDraft(await api.removeLine(id)));
  const swap = (lineId: string, swapId: string) => run(async () => setDraft(await api.swap(lineId, swapId)));
  const confirm = () => run(async () => {
    const placed = await api.confirm();
    setOrder(placed);
    setDraft(null);
  });

  const name = (id: string) => catalog?.get(id)?.name ?? id;
  const price = (id: string) => catalog?.get(id)?.price_inr ?? 0;

  return (
    <section className="space-y-6">
      <div className="flex items-center justify-between">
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

      {error && (
        <div className="rounded-md border border-border bg-muted px-3 py-2 text-sm text-destructive">
          {error}
        </div>
      )}

      {order && (
        <Card className="bg-muted p-4">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Check className="h-4 w-4" />
            Order placed
            <span className="font-normal text-muted-foreground">mock pay</span>
          </div>
          <div className="mt-1 text-xs text-muted-foreground tabular-nums">
            {order.order_id} · {order.lines.length} item{order.lines.length === 1 ? '' : 's'} · {rupees(order.totals.payable)}
          </div>
        </Card>
      )}

      {!draft && !order && (
        <p className="text-sm text-muted-foreground">
          No draft yet. Generate a digest, or share an intent on the Intent tab.
        </p>
      )}

      {draft && (
        <div className="space-y-5">
          {draft.mission.occasion === 'recipe_dynamic' && (
            <p className="text-xs text-muted-foreground">
              From your reel — {draft.mission.explicit_items.length} ingredients,{' '}
              {draft.have_already.length} already in your pantry, {draft.lines.length} added.
            </p>
          )}
          {draft.mission.occasion !== 'recipe_dynamic' && draft.mission.occasion !== 'digest' && (
            <p className="text-xs text-muted-foreground">
              {draft.mission.occasion.replace(/_/g, ' ')}
              {draft.mission.servings ? ` · ${draft.mission.servings} servings` : ''}
              {draft.mission.constraints.budget_inr ? ` · ₹${draft.mission.constraints.budget_inr} budget` : ''}
            </p>
          )}

          <CompletenessBar pct={draft.completeness_pct} />

          <div className="space-y-2.5">
            {draft.lines.map((line) => (
              <LineCard
                key={line.product_id}
                line={line}
                name={name}
                price={price}
                onRemove={() => remove(line.product_id)}
                onSwap={(swapId) => swap(line.product_id, swapId)}
                disabled={busy}
              />
            ))}
            {draft.lines.length === 0 && (
              <p className="text-sm text-muted-foreground">Basket is empty.</p>
            )}
          </div>

          {draft.have_already.length > 0 && (
            <div>
              <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Already have
              </div>
              <ul className="space-y-1 text-sm text-muted-foreground">
                {draft.have_already.map((h) => (
                  <li key={h.product_id} className="line-through decoration-border">
                    {name(h.product_id)}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <TotalsBreakdown draft={draft} />

          <Button className="w-full" onClick={confirm} disabled={busy || draft.lines.length === 0}>
            Confirm · {rupees(draft.totals.payable)}
          </Button>
        </div>
      )}
    </section>
  );
}

interface LineCardProps {
  line: CartLine;
  name: (id: string) => string;
  price: (id: string) => number;
  onRemove: () => void;
  onSwap: (swapId: string) => void;
  disabled: boolean;
}

function LineCard({ line, name, price, onRemove, onSwap, disabled }: LineCardProps) {
  return (
    <Card className="p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-baseline gap-1.5">
            <span className="truncate text-sm font-medium">{name(line.product_id)}</span>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">×{line.qty}</span>
          </div>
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
            className="text-xs text-muted-foreground transition-colors hover:text-destructive disabled:opacity-50"
          >
            Remove
          </button>
        </div>
      </div>

      <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">{line.why}</p>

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
              className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:border-ring hover:text-foreground disabled:opacity-50"
            >
              <span>{s.axis}</span>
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
      {row('Items', t.items)}
      {row('Delivery', t.delivery_fee)}
      {row('Handling', t.handling_fee)}
      {row('Platform fee', t.platform_fee)}
      <div className="my-1 h-px bg-border" />
      {row('Payable', t.payable, true)}
    </div>
  );
}
