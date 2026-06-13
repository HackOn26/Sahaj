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
    <section className="space-y-4">
      <div className="space-y-2">
        <h1 className="text-lg font-semibold tracking-tight">Ghar group</h1>
        <SimulatedLabel note="adapter — no real WhatsApp" />
      </div>

      <div className="min-h-[260px] space-y-2.5 rounded-lg border border-border bg-muted/40 p-3">
        {bubbles.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Try typing <span className="font-medium text-foreground">doodh khatam</span> — Sahaj adds
            milk to your draft, tagged from the group.
          </p>
        )}
        {bubbles.map((b, i) => (
          <div key={i} className={cn('flex', b.from === 'you' ? 'justify-end' : 'justify-start')}>
            <div
              className={cn(
                'max-w-[82%] rounded-lg px-3 py-2 text-sm',
                b.from === 'you'
                  ? 'bg-primary text-primary-foreground'
                  : 'border border-border bg-background',
              )}
            >
              <div>{b.text}</div>
              {b.lines && (
                <ul className="mt-2 space-y-1.5">
                  {b.lines.map((l, j) => (
                    <li key={j} className="flex items-center gap-2 text-xs">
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

      <div className="flex gap-2">
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void send(text);
          }}
          placeholder="Message the group…"
        />
        <Button variant="secondary" size="sm" onClick={() => send('doodh khatam')} disabled={busy}>
          doodh khatam
        </Button>
        <Button size="sm" onClick={() => send(text)} disabled={busy || !text.trim()}>
          Send
        </Button>
      </div>

      <Link href="/" className="block text-center text-xs text-muted-foreground hover:text-foreground">
        View draft basket
      </Link>
    </section>
  );
}
