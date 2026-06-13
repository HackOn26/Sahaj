'use client';

// Screen 4 — the simulated Ghar (family WhatsApp) group adapter. There is NO
// real WhatsApp integration; this posts to a local webhook. "doodh khatam"
// becomes a restock draft line tagged "from Ghar group".
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { api, type ProductLite } from '@/lib/client';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { SimulatedLabel, SourceTag } from './chips';

interface Bubble {
  from: 'you' | 'sahaj';
  text: string;
  lines?: { name: string; tag?: string }[];
}

export function GharScreen() {
  const [catalog, setCatalog] = useState<Map<string, ProductLite> | null>(null);
  const [bubbles, setBubbles] = useState<Bubble[]>(() => {
    // Load from localStorage on mount
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('ghar_chat_bubbles');
      if (saved) {
        try {
          return JSON.parse(saved) as Bubble[];
        } catch {
          return [];
        }
      }
    }
    return [];
  });
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void api.getCatalog().then((products) => setCatalog(new Map(products.map((p) => [p.product_id, p]))));
  }, []);

  // Save to localStorage whenever bubbles change
  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('ghar_chat_bubbles', JSON.stringify(bubbles));
    }
  }, [bubbles]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [bubbles]);

  const send = async (message: string) => {
    if (!message.trim()) return;
    setBusy(true);
    setBubbles((b) => [...b, { from: 'you', text: message }]);
    setText('');
    try {
      const result = await api.postWhatsapp(message);
      if (result.ok && result.draft) {
        const lines = result.draft.lines.map((l) => ({
          name: catalog?.get(l.product_id)?.name ?? l.product_id,
          tag: l.source_tag,
        }));
        setBubbles((b) => [...b, { from: 'sahaj', text: 'Updated your draft basket:', lines }]);
      } else if (result.parseFailed) {
        setBubbles((b) => [...b, { from: 'sahaj', text: result.parseFailed?.clarify ?? 'Could not parse that.' }]);
      }
    } catch (err) {
      setBubbles((b) => [...b, { from: 'sahaj', text: err instanceof Error ? err.message : 'failed' }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        <h1 className="t-h2">Ghar group</h1>
        <SimulatedLabel note="adapter — no real WhatsApp" />
      </div>

      <div style={{
        minHeight: '260px',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-3)',
        borderRadius: 'var(--radius-lg)',
        border: '1px solid var(--border-default)',
        background: 'var(--bg-secondary)',
        padding: 'var(--space-3)',
      }}>
        {bubbles.length === 0 && (
          <p className="t-body t-muted">
            Try typing <span style={{ fontWeight: '500', color: 'var(--text-primary)' }}>doodh khatam</span> — Sahaj adds
            milk to your draft, tagged from the group.
          </p>
        )}
        {bubbles.map((b, i) => (
          <div key={i} style={{
            display: 'flex',
            justifyContent: b.from === 'you' ? 'flex-end' : 'flex-start',
          }}>
            <div style={{
              maxWidth: '82%',
              borderRadius: 'var(--radius-lg)',
              padding: 'var(--space-2) var(--space-3)',
              fontSize: '14px',
              background: b.from === 'you' ? 'var(--text-primary)' : 'var(--bg-primary)',
              color: b.from === 'you' ? 'var(--text-inverse)' : 'var(--text-primary)',
              border: b.from === 'you' ? 'none' : '1px solid var(--border-default)',
            }}>
              <div>{b.text}</div>
              {b.lines && (
                <ul style={{
                  marginTop: 'var(--space-2)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 'var(--space-2)',
                }}>
                  {b.lines.map((l, j) => (
                    <li key={j} className="t-small" style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 'var(--space-2)',
                    }}>
                      <span>{l.name}</span>
                      {l.tag && <SourceTag tag={l.tag} />}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void send(text);
          }}
          placeholder="Message the group…"
          style={{ flex: 1 }}
        />
        <button className="btn-secondary" onClick={() => send('doodh khatam')} disabled={busy}>
          doodh khatam
        </button>
        <button className="btn-primary" onClick={() => send(text)} disabled={busy || !text.trim()}>
          Send
        </button>
      </div>

      <Link href="/" className="t-small t-muted" style={{
        display: 'block',
        textAlign: 'center',
        textDecoration: 'none',
        transition: 'color 0.15s',
      }}
      onMouseEnter={(e) => e.currentTarget.style.color = 'var(--text-primary)'}
      onMouseLeave={(e) => e.currentTarget.style.color = 'var(--text-secondary)'}>
        View draft basket
      </Link>
    </section>
  );
}
