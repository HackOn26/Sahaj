'use client';

// Screen 1 — the 10-second draft basket review. Renders the current draft with
// confidence chips, why-strings, check badges, swap chips, warn banners, the
// "you have this" section, completeness bar, all-fees-in totals, and the
// Confirm / Generate-digest actions. Never auto-charges: an order is created
// only by the explicit Confirm button (POST /api/basket/confirm {confirm:true}).
import { useCallback, useEffect, useState } from 'react';
import { api, type ProductLite } from '@/lib/client';
import { rupees } from '@/lib/format';
import type { CartLine, DraftBasket as Draft, Order } from '@/core/types';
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
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Draft basket</h1>
        <button
          onClick={generate}
          disabled={busy}
          className="rounded-full bg-stone-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
        >
          Generate digest
        </button>
      </div>
      <p className="text-xs text-stone-400">
        Generate digest is the demo trigger for the scheduled job. Nothing is
        charged until you confirm.
      </p>

      {error && (
        <div className="rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </div>
      )}

      {order && (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-3 text-sm text-emerald-800">
          <div className="font-semibold">Order placed (mock pay)</div>
          <div className="text-xs">
            {order.order_id} · {order.lines.length} item(s) · {rupees(order.totals.payable)}
          </div>
        </div>
      )}

      {!draft && !order && (
        <p className="text-sm text-stone-500">
          No draft yet. Press Generate digest, or share an intent on the Intent
          tab.
        </p>
      )}

      {draft && (
        <>
          {draft.mission.occasion === 'recipe_dynamic' && (
            <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-800">
              From your reel — {draft.mission.explicit_items.length} ingredients ·{' '}
              {draft.have_already.length} already in your pantry · {draft.lines.length} added
            </div>
          )}
          {draft.mission.occasion !== 'recipe_dynamic' && draft.mission.occasion !== 'digest' && (
            <div className="text-xs text-stone-400">
              Mission: {draft.mission.occasion.replace(/_/g, ' ')}
              {draft.mission.servings ? ` · ${draft.mission.servings} servings` : ''}
              {draft.mission.constraints.budget_inr ? ` · ₹${draft.mission.constraints.budget_inr} budget` : ''}
            </div>
          )}
          <CompletenessBar pct={draft.completeness_pct} />

          <div className="space-y-3">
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
              <p className="text-sm text-stone-500">Basket is empty.</p>
            )}
          </div>

          {draft.have_already.length > 0 && (
            <div className="rounded-lg bg-stone-50 px-3 py-2">
              <div className="mb-1 text-xs font-medium uppercase tracking-wide text-stone-400">
                You already have
              </div>
              <ul className="space-y-0.5 text-sm text-stone-400 line-through">
                {draft.have_already.map((h) => (
                  <li key={h.product_id}>{name(h.product_id)}</li>
                ))}
              </ul>
            </div>
          )}

          <TotalsBreakdown draft={draft} />

          <button
            onClick={confirm}
            disabled={busy || draft.lines.length === 0}
            className="w-full rounded-lg bg-emerald-600 py-3 text-sm font-semibold text-white disabled:opacity-50"
          >
            Confirm · {rupees(draft.totals.payable)}
          </button>
        </>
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
    <div className="rounded-lg border border-stone-200 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate font-medium">{name(line.product_id)}</span>
            <span className="shrink-0 text-sm text-stone-500">×{line.qty}</span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <ConfidenceChip value={line.confidence} />
            {line.source_tag && <SourceTag tag={line.source_tag} />}
            {line.channel === 'suggest' && (
              <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[11px] text-stone-700">
                Add?
              </span>
            )}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className="font-semibold">{rupees(price(line.product_id) * line.qty)}</span>
          <button
            onClick={onRemove}
            disabled={disabled}
            className="text-xs text-stone-400 hover:text-rose-600 disabled:opacity-50"
          >
            Remove
          </button>
        </div>
      </div>

      <p className="mt-2 text-xs text-stone-600">{line.why}</p>

      {line.warn && (
        <div className="mt-2">
          <WarnBanner reason={line.warn.reason} />
        </div>
      )}

      <div className="mt-2">
        <CheckBadges checks={line.checks} />
      </div>

      {line.swaps.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {line.swaps.map((s) => (
            <button
              key={s.product_id}
              onClick={() => onSwap(s.product_id)}
              disabled={disabled}
              className="rounded-full border border-stone-300 px-2 py-0.5 text-[11px] text-stone-700 hover:border-stone-500 disabled:opacity-50"
              title={name(s.product_id)}
            >
              {s.axis} · {s.delta_inr >= 0 ? '+' : ''}
              {rupees(s.delta_inr)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function TotalsBreakdown({ draft }: { draft: Draft }) {
  const t = draft.totals;
  const row = (label: string, value: number) => (
    <div className="flex justify-between text-sm">
      <span className="text-stone-500">{label}</span>
      <span>{rupees(value)}</span>
    </div>
  );
  return (
    <div className="space-y-1 rounded-lg bg-stone-50 px-3 py-2">
      {row('Items', t.items)}
      {row('Delivery', t.delivery_fee)}
      {row('Handling', t.handling_fee)}
      {row('Platform fee', t.platform_fee)}
      <div className="mt-1 flex justify-between border-t border-stone-200 pt-1 text-sm font-semibold">
        <span>Payable</span>
        <span>{rupees(t.payable)}</span>
      </div>
    </div>
  );
}
