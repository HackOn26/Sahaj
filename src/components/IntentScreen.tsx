'use client';

// Screen 2 — intent input. A text box, example chips, and a reel/screenshot
// upload. On success the draft is persisted and we move to the basket. A
// ParseFailed renders an inline clarify note (the LLM never guesses).
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client';
import type { ParseFailed } from '@/core/types';
import { Skeleton } from '@/components/ui/skeleton';

const EXAMPLES = ['Movie night for 6 under ₹800', 'Breakfast for the week'];

export function IntentScreen() {
  const router = useRouter();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [clarify, setClarify] = useState<ParseFailed | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const submitText = async (value: string) => {
    if (!value.trim()) return;
    await submit({ text: value, source: 'in_app_text' });
  };

  const submit = async (body: { text?: string; image_b64?: string; source: string }) => {
    setBusy(true);
    setClarify(null);
    setError(null);
    try {
      const t0 = performance.now();
      const result = await api.postIntent(body);
      if (result.ok) {
        sessionStorage.setItem('sahaj_assembly_ms', String(Math.round(performance.now() - t0)));
        router.push('/');
      } else if (result.parseFailed) {
        setClarify(result.parseFailed);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'request failed');
    } finally {
      setBusy(false);
    }
  };

  const onFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      void submit({ image_b64: dataUrl, source: 'screenshot' });
    };
    reader.readAsDataURL(file);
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
        What do you need?
      </h1>
      <p style={{
        fontSize: '14px',
        color: '#565959',
        marginBottom: '24px',
      }}>
        Type it, pick an example, or share a recipe reel.
      </p>

      {/* Intent Input */}
      <div style={{
        background: '#FFFFFF',
        border: '1px solid #E7E7E7',
        borderRadius: '8px',
        padding: '16px',
        marginBottom: '16px',
      }}>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g. Movie night for 6 under ₹800, or doodh khatam"
          rows={3}
          style={{
            width: '100%',
            padding: '10px 12px',
            fontSize: '14px',
            color: '#0F1111',
            border: '1px solid #D5D9D9',
            borderRadius: '6px',
            background: '#FFFFFF',
            resize: 'vertical',
            outline: 'none',
            fontFamily: 'inherit',
            lineHeight: '1.5',
            marginBottom: '12px',
          }}
          onFocus={e => e.currentTarget.style.borderColor = '#FF9900'}
          onBlur={e => e.currentTarget.style.borderColor = '#D5D9D9'}
        />
        <button
          onClick={() => submitText(text)}
          disabled={busy || !text.trim()}
          style={{
            width: '100%',
            padding: '10px 24px',
            background: '#FF9900',
            color: '#0F1111',
            border: '1px solid #FFA41C',
            borderRadius: '8px',
            fontSize: '14px',
            fontWeight: '600',
            cursor: (busy || !text.trim()) ? 'not-allowed' : 'pointer',
            transition: 'background 0.15s',
            opacity: (busy || !text.trim()) ? 0.6 : 1,
          }}
          onMouseEnter={e => !busy && text.trim() && (e.currentTarget.style.background = '#FA8900')}
          onMouseLeave={e => !busy && (e.currentTarget.style.background = '#FF9900')}
        >
          Compile to basket
        </button>
      </div>

      {/* Examples */}
      <div style={{ marginBottom: '16px' }}>
        <div style={{
          fontSize: '11px',
          fontWeight: '600',
          color: '#565959',
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          marginBottom: '10px',
        }}>
          Examples
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              onClick={() => submitText(ex)}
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
                opacity: busy ? 0.5 : 1,
              }}
              onMouseEnter={e => !busy && (e.currentTarget.style.background = '#F0F2F2')}
              onMouseLeave={e => (e.currentTarget.style.background = '#FFFFFF')}
            >
              {ex}
            </button>
          ))}
        </div>
      </div>

      {/* Recipe Reel */}
      <div>
        <div style={{
          fontSize: '11px',
          fontWeight: '600',
          color: '#565959',
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          marginBottom: '10px',
        }}>
          Recipe reel
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onFile(file);
          }}
        />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
          <button
            onClick={() => fileRef.current?.click()}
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
              opacity: busy ? 0.5 : 1,
            }}
            onMouseEnter={e => !busy && (e.currentTarget.style.background = '#F0F2F2')}
            onMouseLeave={e => (e.currentTarget.style.background = '#FFFFFF')}
          >
            Upload screenshot
          </button>
          <button
            onClick={() => submit({ image_b64: 'sample-reel', source: 'screenshot' })}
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
              opacity: busy ? 0.5 : 1,
            }}
            onMouseEnter={e => !busy && (e.currentTarget.style.background = '#F0F2F2')}
            onMouseLeave={e => (e.currentTarget.style.background = '#FFFFFF')}
          >
            Use sample reel
          </button>
        </div>
        <p style={{
          fontSize: '12px',
          color: '#565959',
        }}>
          Mock mode extracts the seeded veg-biryani recipe from any image.
        </p>
      </div>

      {busy && (
        <div style={{ marginTop: '24px' }}>
          <p style={{ fontSize: '14px', color: '#565959', marginBottom: '16px' }}>Building your basket…</p>
          {[0, 1, 2].map((i) => (
            <div key={i} style={{
              background: '#FFFFFF',
              border: '1px solid #E7E7E7',
              borderRadius: '8px',
              padding: '14px',
              marginBottom: '12px',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                <Skeleton className="h-4 w-2/5" />
                <Skeleton className="h-4 w-10" />
              </div>
              <Skeleton className="h-3 w-1/4" style={{ marginBottom: '6px' }} />
              <Skeleton className="h-3 w-3/4" />
            </div>
          ))}
        </div>
      )}

      {clarify && (
        <div style={{
          marginTop: '16px',
          background: '#FFFBEB',
          border: '1px solid #FAC775',
          borderRadius: '8px',
          padding: '12px 16px',
        }}>
          <div style={{ fontSize: '14px', fontWeight: '500', color: '#854F0B' }}>Need a bit more</div>
          <div style={{ fontSize: '13px', color: '#854F0B', marginTop: '4px', opacity: 0.9 }}>{clarify.clarify}</div>
        </div>
      )}

      {error && (
        <div style={{
          marginTop: '16px',
          background: '#FEF2F2',
          border: '1px solid #FECACA',
          borderRadius: '8px',
          padding: '12px 16px',
          fontSize: '14px',
          color: '#CC0C39',
        }}>
          {error}
        </div>
      )}
    </div>
  );
}
