'use client';

// Add a user-chosen item. The server enforces the constitution; an allergen
// item is refused with a visible message (P1.3 — the guardrail you can see).
import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { api, type ProductLite } from '@/lib/client';
import { rupees } from '@/lib/format';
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
    <div>
      <div style={{
        fontSize: '11px',
        fontWeight: '600',
        color: '#565959',
        letterSpacing: '0.08em',
        textTransform: 'uppercase',
        marginBottom: '10px',
      }}>
        Add an item
      </div>
      
      {recent.length > 0 && (
        <div style={{ marginBottom: '12px' }}>
          <div style={{ fontSize: '12px', color: '#565959', marginBottom: '8px' }}>
            From your recent orders
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {recent.map((p) => (
              <button
                key={p.product_id}
                onClick={() => add(p.product_id)}
                disabled={busy || disabled}
                title={p.name}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '4px 10px',
                  border: '1px solid #D5D9D9',
                  borderRadius: '16px',
                  background: '#FFFFFF',
                  fontSize: '12px',
                  color: '#007185',
                  cursor: (busy || disabled) ? 'not-allowed' : 'pointer',
                  opacity: (busy || disabled) ? 0.5 : 1,
                  transition: 'all 0.15s',
                }}
                onMouseEnter={e => !(busy || disabled) && (e.currentTarget.style.background = '#F0F2F2')}
                onMouseLeave={e => (e.currentTarget.style.background = '#FFFFFF')}
              >
                <Plus style={{ width: '12px', height: '12px' }} />
                <span style={{ maxWidth: '140px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {p.name}
                </span>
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
        style={{
          width: '100%',
          padding: '8px 12px',
          fontSize: '14px',
          color: '#0F1111',
          border: '1px solid #D5D9D9',
          borderRadius: '4px',
          background: '#FFFFFF',
          outline: 'none',
          marginBottom: '8px',
        }}
        onFocus={e => e.currentTarget.style.borderColor = '#FF9900'}
        onBlur={e => e.currentTarget.style.borderColor = '#D5D9D9'}
      />
      
      {block && (
        <div role="alert" style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          padding: '8px 12px',
          background: '#FEF2F2',
          border: '1px solid #FECACA',
          borderRadius: '6px',
          fontSize: '13px',
          fontWeight: '500',
          color: '#CC0C39',
          marginBottom: '8px',
        }}>
          <X style={{ width: '14px', height: '14px', flexShrink: 0 }} />
          {block}
        </div>
      )}
      
      {results.length > 0 && (
        <div style={{
          border: '1px solid #E7E7E7',
          borderRadius: '8px',
          overflow: 'hidden',
          background: '#FFFFFF',
        }}>
          {results.map((p, i) => (
            <button
              key={p.product_id}
              onClick={() => add(p.product_id)}
              disabled={busy || disabled}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                padding: '12px 16px',
                borderBottom: i < results.length - 1 ? '1px solid #F0F2F2' : 'none',
                background: 'none',
                border: 'none',
                borderBottom: i < results.length - 1 ? '1px solid #F0F2F2' : 'none',
                textAlign: 'left',
                fontSize: '14px',
                cursor: (busy || disabled) ? 'not-allowed' : 'pointer',
                opacity: (busy || disabled) ? 0.5 : 1,
                transition: 'background 0.15s',
              }}
              onMouseEnter={e => !(busy || disabled) && (e.currentTarget.style.background = '#F7F8F8')}
              onMouseLeave={e => (e.currentTarget.style.background = 'none')}
            >
              <span style={{
                minWidth: 0,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                color: '#0F1111',
              }}>
                {p.name}
              </span>
              <span style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                flexShrink: 0,
                fontSize: '13px',
                color: '#565959',
              }}>
                <span style={{ fontFamily: 'monospace' }}>{rupees(p.price_inr)}</span>
                <Plus style={{ width: '14px', height: '14px' }} />
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
