'use client';

// Add a user-chosen item. The server enforces the constitution; an allergen
// item is refused with a visible message (P1.3 — the guardrail you can see).
import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { api, type ProductLite } from '@/lib/client';
import { rupees } from '@/lib/format';
import type { DraftBasket } from '@/core/types';
import { ProductImage } from './ProductImage';

interface AddItemProps {
  catalog: Map<string, ProductLite>;
  /** The household's own recent purchases, for one-tap re-add (S5). */
  recent: ProductLite[];
  onAdded: (draft: DraftBasket) => void;
  disabled: boolean;
}

export function AddItem({ catalog, recent, onAdded, disabled }: AddItemProps) {
  const [query, setQuery] = useState('');
  const [block, setBlock] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const results =
    query.trim().length >= 2
      ? [...catalog.values()].filter((p) => p.name.toLowerCase().includes(query.toLowerCase())).slice(0, 6)
      : [];

  const add = async (id: string) => {
    setBusy(true);
    setBlock(null);
    try {
      const r = await api.addItem(id);
      if (r.ok && r.draft) {
        onAdded(r.draft);
        setQuery('');
      } else if (r.error) {
        setBlock(r.error);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="swiss-section-label">Add an item</div>

      {recent.length > 0 && (
        <div className="mb-3">
          <div className="mb-2 t-small t-muted">From your recent orders</div>
          <div className="flex flex-wrap gap-2">
            {recent.map((p) => (
              <button
                key={p.product_id}
                onClick={() => add(p.product_id)}
                disabled={busy || disabled}
                title={p.name}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1 text-xs text-foreground transition-colors hover:bg-muted disabled:opacity-50"
              >
                <Plus className="h-3 w-3 shrink-0" aria-hidden />
                <span className="max-w-[140px] truncate">{p.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <input
        type="text"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setBlock(null);
        }}
        placeholder="Search by name…"
        disabled={disabled}
        className="mb-2"
      />

      {block && (
        <div
          role="alert"
          className="mb-2 flex items-center gap-1.5 rounded-md border border-destructive/30 bg-destructive-soft px-3 py-2 text-[13px] font-medium text-destructive"
        >
          <X className="h-3.5 w-3.5 shrink-0" aria-hidden />
          {block}
        </div>
      )}

      {results.length > 0 && (
        <div className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
          {results.map((p, i) => (
            <button
              key={p.product_id}
              onClick={() => add(p.product_id)}
              disabled={busy || disabled}
              className={`flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm transition-colors hover:bg-muted disabled:opacity-50 ${
                i < results.length - 1 ? 'border-b border-border' : ''
              }`}
            >
              <span className="flex min-w-0 items-center gap-3">
                <ProductImage
                  productId={p.product_id}
                  category={p.category}
                  name={p.name}
                  size={44}
                  className="shrink-0 rounded-md"
                />
                <span className="min-w-0 truncate text-foreground">{p.name}</span>
              </span>
              <span className="flex shrink-0 items-center gap-2 t-small t-muted">
                <span className="font-mono tabular-nums">{rupees(p.price_inr)}</span>
                <Plus className="h-3.5 w-3.5" aria-hidden />
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
