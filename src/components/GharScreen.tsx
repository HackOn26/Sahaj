'use client';

// Screen 4 — the simulated Ghar (family WhatsApp) group adapter. There is NO
// real WhatsApp integration; this posts to a local webhook. "doodh khatam"
// becomes a restock draft line tagged "from Ghar group".
import { useEffect, useRef, useState } from 'react';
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
    <div style={{
      maxWidth: '900px',
      margin: '0 auto',
      padding: '24px 20px',
    }}>
      <h1 style={{
        fontSize: '24px',
        fontWeight: '400',
        color: '#0F1111',
        marginBottom: '8px',
      }}>
        Ghar group
      </h1>
      <div style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        background: '#F7F8F8',
        border: '1px solid #E7E7E7',
        borderRadius: '4px',
        padding: '4px 10px',
        marginBottom: '16px',
      }}>
        <span style={{ fontSize: '11px', fontWeight: '500', color: '#565959', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
          Simulated
        </span>
        <span style={{ fontSize: '12px', color: '#9B9B96' }}>
          · no real WhatsApp
        </span>
      </div>

      <div style={{
        minHeight: '260px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        borderRadius: '8px',
        border: '1px solid #E7E7E7',
        background: '#FFFFFF',
        padding: '16px',
        marginBottom: '16px',
      }}>
        {bubbles.length === 0 && (
          <p style={{
            fontSize: '14px',
            color: '#565959',
            lineHeight: '1.6',
          }}>
            Try typing <span style={{ fontWeight: '500', color: '#0F1111' }}>doodh khatam</span> — Sahaj adds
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
              borderRadius: '8px',
              padding: '10px 14px',
              fontSize: '14px',
              background: b.from === 'you' ? '#FF9900' : '#F7F8F8',
              color: b.from === 'you' ? '#FFFFFF' : '#0F1111',
              border: b.from === 'you' ? 'none' : '1px solid #E7E7E7',
            }}>
              <div>{b.text}</div>
              {b.lines && (
                <ul style={{
                  marginTop: '10px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  listStyle: 'none',
                  padding: 0,
                }}>
                  {b.lines.map((l, j) => (
                    <li key={j} style={{
                      fontSize: '13px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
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

      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void send(text);
          }}
          placeholder="Message the group…"
          style={{
            flex: 1,
            padding: '8px 12px',
            fontSize: '14px',
            color: '#0F1111',
            border: '1px solid #D5D9D9',
            borderRadius: '6px',
            background: '#FFFFFF',
            outline: 'none',
          }}
          onFocus={e => e.currentTarget.style.borderColor = '#FF9900'}
          onBlur={e => e.currentTarget.style.borderColor = '#D5D9D9'}
        />
        <button
          onClick={() => send('doodh khatam')}
          disabled={busy}
          style={{
            padding: '8px 16px',
            background: '#FFFFFF',
            color: '#0F1111',
            border: '1px solid #D5D9D9',
            borderRadius: '6px',
            fontSize: '13px',
            fontWeight: '500',
            cursor: busy ? 'not-allowed' : 'pointer',
            transition: 'all 0.15s',
            whiteSpace: 'nowrap',
            opacity: busy ? 0.5 : 1,
          }}
          onMouseEnter={e => !busy && (e.currentTarget.style.background = '#F0F2F2')}
          onMouseLeave={e => (e.currentTarget.style.background = '#FFFFFF')}
        >
          doodh khatam
        </button>
        <button
          onClick={() => send(text)}
          disabled={busy || !text.trim()}
          style={{
            padding: '8px 20px',
            background: '#FF9900',
            color: '#0F1111',
            border: '1px solid #FFA41C',
            borderRadius: '6px',
            fontSize: '13px',
            fontWeight: '600',
            cursor: (busy || !text.trim()) ? 'not-allowed' : 'pointer',
            transition: 'background 0.15s',
            opacity: (busy || !text.trim()) ? 0.6 : 1,
          }}
          onMouseEnter={e => !busy && text.trim() && (e.currentTarget.style.background = '#FA8900')}
          onMouseLeave={e => (e.currentTarget.style.background = '#FF9900')}
        >
          Send
        </button>
      </div>

      <a
        href="/"
        style={{
          display: 'block',
          textAlign: 'center',
          fontSize: '13px',
          color: '#007185',
          textDecoration: 'none',
        }}
      >
        View draft basket
      </a>
    </div>
  );
}
