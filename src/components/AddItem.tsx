'use client';

// Add a user-chosen item. The server enforces the constitution; an allergen
// item is refused with a visible message (P1.3 — the guardrail you can see).
import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { api, type ProductLite } from '@/lib/client';
import { rupees } from '@/lib/format';
import { Input } from '@/components/ui/input';
import type { DraftBasket } from '@/core/types';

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
    <div className="space-y-2">
      <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Add an item</div>
      {recent.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[11px] text-muted-foreground">From your recent orders</div>
          <div className="flex flex-wrap gap-1.5">
            {recent.map((p) => (
              <button
                key={p.product_id}
                onClick={() => add(p.product_id)}
                disabled={busy || disabled}
                title={p.name}
                className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-xs transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none disabled:opacity-50"
              >
                <Plus className="h-3 w-3 text-muted-foreground" />
                <span className="max-w-[140px] truncate">{p.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <Input
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setBlock(null);
        }}
        placeholder="Search by name…"
        disabled={disabled}
      />
      {block && (
        <div
          role="alert"
          className="flex items-center gap-1.5 rounded-md border border-destructive/30 bg-destructive-soft px-2.5 py-1.5 text-xs font-medium text-destructive"
        >
          <X className="h-3.5 w-3.5 shrink-0" />
          {block}
        </div>
      )}
      {results.length > 0 && (
        <ul className="divide-y divide-border overflow-hidden rounded-md border border-border">
          {results.map((p) => (
            <li key={p.product_id}>
              <button
                onClick={() => add(p.product_id)}
                disabled={busy || disabled}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none disabled:opacity-50"
              >
                <span className="min-w-0 truncate">{p.name}</span>
                <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                  <span className="tabular-nums">{rupees(p.price_inr)}</span>
                  <Plus className="h-3.5 w-3.5" />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
