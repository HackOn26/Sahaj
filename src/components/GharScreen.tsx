'use client';

// Screen 4 — the simulated Ghar (family WhatsApp) group adapter. There is NO
// real WhatsApp integration; this posts to a local webhook. A message like
// "doodh khatam" becomes a restock draft line tagged "from Ghar group".
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { api, type ProductLite } from '@/lib/client';
import { SimulatedLabel } from './chips';

interface Bubble {
  from: 'you' | 'sahaj';
  text: string;
  lines?: { name: string; tag?: string }[];
}

export function GharScreen() {
  const [catalog, setCatalog] = useState<Map<string, ProductLite> | null>(null);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void api.getCatalog().then((products) => setCatalog(new Map(products.map((p) => [p.product_id, p]))));
  }, []);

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
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Ghar group</h1>
      </div>
      <SimulatedLabel note="Ghar group adapter (no real WhatsApp)" />

      <div className="min-h-[240px] space-y-2 rounded-lg bg-stone-50 p-3">
        {bubbles.length === 0 && (
          <p className="text-sm text-stone-400">
            Try typing <span className="font-medium">doodh khatam</span> — Sahaj
            adds milk to your draft, tagged from the group.
          </p>
        )}
        {bubbles.map((b, i) => (
          <div key={i} className={`flex ${b.from === 'you' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${
                b.from === 'you' ? 'bg-emerald-600 text-white' : 'bg-white text-stone-800 shadow-sm'
              }`}
            >
              <div>{b.text}</div>
              {b.lines && (
                <ul className="mt-1 space-y-1">
                  {b.lines.map((l, j) => (
                    <li key={j} className="text-xs">
                      • {l.name}
                      {l.tag && (
                        <span className="ml-1 rounded-full bg-sky-100 px-1.5 py-0.5 text-[10px] text-sky-800">
                          {l.tag}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <div className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void send(text);
          }}
          placeholder="Message the group…"
          className="flex-1 rounded-full border border-stone-300 px-3 py-2 text-sm"
        />
        <button
          onClick={() => send('doodh khatam')}
          disabled={busy}
          className="rounded-full bg-stone-100 px-3 py-2 text-xs text-stone-700 disabled:opacity-50"
        >
          doodh khatam
        </button>
        <button
          onClick={() => send(text)}
          disabled={busy || !text.trim()}
          className="rounded-full bg-stone-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          Send
        </button>
      </div>

      <Link href="/" className="block text-center text-xs text-emerald-700">
        View draft basket →
      </Link>
    </section>
  );
}
