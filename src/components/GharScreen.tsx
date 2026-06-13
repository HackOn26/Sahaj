'use client';

// Screen 4 — the simulated Ghar (family WhatsApp) group adapter. There is NO
// real WhatsApp integration; this posts to a local webhook. "doodh khatam"
// becomes a restock draft line tagged "from Ghar group".
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Send } from 'lucide-react';
import { api, type ProductLite } from '@/lib/client';
import { SourceTag } from './chips';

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
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      {/* Page header */}
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="t-h1">Ghar group</h1>
          <span className="badge badge-neutral">
            Simulated · no real WhatsApp
          </span>
        </div>
        <p className="mt-1 t-body t-muted">
          A stand-in for your family WhatsApp. Messages post to a local webhook and update your draft.
        </p>
      </div>

      {/* Conversation */}
      <div className="flex min-h-[280px] flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-sm">
        {bubbles.length === 0 && (
          <p className="t-body t-muted leading-relaxed">
            Try typing <span className="font-medium text-foreground">doodh khatam</span> — Sahaj adds milk to your
            draft, tagged from the group.
          </p>
        )}
        {bubbles.map((b, i) => (
          <div key={i} className={`flex ${b.from === 'you' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[82%] rounded-lg px-3.5 py-2.5 text-sm ${
                b.from === 'you'
                  ? 'bg-primary text-primary-foreground'
                  : 'border border-border bg-secondary text-foreground'
              }`}
            >
              <div>{b.text}</div>
              {b.lines && (
                <ul className="mt-2.5 flex list-none flex-col gap-1.5 p-0">
                  {b.lines.map((l, j) => (
                    <li key={j} className="flex items-center gap-2 text-[13px]">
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

      {/* Composer */}
      <div className="flex flex-wrap gap-2 sm:flex-nowrap">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void send(text);
          }}
          placeholder="Message the group…"
          className="min-w-0 flex-1"
        />
        <button onClick={() => send('doodh khatam')} disabled={busy} className="btn-secondary whitespace-nowrap">
          doodh khatam
        </button>
        <button
          onClick={() => send(text)}
          disabled={busy || !text.trim()}
          className="inline-flex items-center gap-2 rounded-md bg-primary px-5 py-2 text-[13px] font-semibold text-primary-foreground transition-opacity hover:opacity-95 disabled:opacity-60"
        >
          <Send className="h-3.5 w-3.5" aria-hidden />
          Send
        </button>
      </div>

      <Link href="/" className="text-center text-[13px] font-medium" style={{ color: 'var(--brand)' }}>
        View draft basket
      </Link>
    </div>
  );
}
