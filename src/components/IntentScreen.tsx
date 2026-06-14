'use client';

// Screen 2 — intent input. A text box, example chips, and a reel/screenshot
// upload. On success the draft is persisted and we move to the basket. A
// ParseFailed renders an inline clarify note (the LLM never guesses).
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ImagePlus, Mic, MicOff, Sparkles } from 'lucide-react';
import { api } from '@/lib/client';
import type { ParseFailed } from '@/core/types';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';

const EXAMPLES = ['Movie night for 6 under ₹800', 'Breakfast items for 4 people'];

// Minimal typing for the browser SpeechRecognition API (not in lib.dom).
interface SpeechResultEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: SpeechResultEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function IntentScreen() {
  const router = useRouter();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [clarify, setClarify] = useState<ParseFailed | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  // SSR-safe capability check — only touch window in an effect.
  useEffect(() => {
    setVoiceSupported(getSpeechRecognitionCtor() !== null);
    return () => recognitionRef.current?.stop();
  }, []);

  const startVoice = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;
    const recognition = new Ctor();
    recognition.lang = 'en-IN'; // supports Hinglish
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript?.trim();
      setListening(false);
      if (transcript) {
        setText(transcript);
        void submit({ text: transcript, source: 'voice' });
      }
    };
    recognition.onerror = () => {
      setListening(false);
      setError("Couldn't hear that — try typing instead.");
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setError(null);
    setListening(true);
    recognition.start();
  };

  const stopVoice = () => {
    recognitionRef.current?.stop();
    setListening(false);
  };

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
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      {/* Page header */}
      <div>
        <h1 className="t-h1">What do you need?</h1>
        <p className="mt-1 t-body t-muted">Type it, pick an example, or share a recipe reel.</p>
      </div>

      {/* Intent input */}
      <div className="swiss-card flex flex-col gap-3 p-5">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g. Movie night for 6 under ₹800, or doodh khatam"
          rows={3}
          className="resize-y"
        />
        <div className="flex items-center gap-2">
          <button
            onClick={() => submitText(text)}
            disabled={busy || !text.trim()}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-md bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95 disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" aria-hidden />
            Compile to basket
          </button>
          {voiceSupported && (
            <button
              onClick={listening ? stopVoice : startVoice}
              disabled={busy}
              aria-label={listening ? 'Stop listening' : 'Speak your request'}
              aria-pressed={listening}
              className={cn(
                'inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-md border transition-colors disabled:opacity-60',
                listening
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-foreground hover:bg-muted',
              )}
            >
              {listening ? (
                <MicOff className="h-[18px] w-[18px] motion-safe:animate-pulse" aria-hidden />
              ) : (
                <Mic className="h-[18px] w-[18px]" aria-hidden />
              )}
            </button>
          )}
        </div>
        {listening && (
          <p className="t-small t-muted motion-safe:animate-pulse" role="status">
            Listening… speak your request.
          </p>
        )}
      </div>

      {/* Examples */}
      <div>
        <div className="swiss-section-label">Examples</div>
        <div className="flex flex-wrap gap-2">
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              onClick={() => submitText(ex)}
              disabled={busy}
              className="rounded-md border border-border bg-card px-4 py-2 text-[13px] font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >
              {ex}
            </button>
          ))}
        </div>
      </div>

      {/* Recipe reel */}
      <div className="swiss-card flex flex-col gap-3">
        <div className="swiss-section-label" style={{ paddingBottom: 0 }}>
          Recipe reel
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onFile(file);
          }}
        />
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            className="btn-secondary inline-flex items-center gap-2"
          >
            <ImagePlus className="h-4 w-4" aria-hidden />
            Upload screenshot
          </button>
          <button onClick={() => submit({ image_b64: 'sample-reel', source: 'screenshot' })} disabled={busy} className="btn-secondary">
            Use sample reel
          </button>
        </div>
        <p className="t-small t-muted">Mock mode extracts the seeded veg-biryani recipe from any image.</p>
      </div>

      {busy && (
        <div className="flex flex-col gap-3">
          <p className="t-body t-muted">Building your basket…</p>
          {[0, 1, 2].map((i) => (
            <div key={i} className="swiss-card p-4">
              <div className="mb-2 flex items-center justify-between">
                <Skeleton className="h-4 w-2/5" />
                <Skeleton className="h-4 w-10" />
              </div>
              <Skeleton className="mb-1.5 h-3 w-1/4" />
              <Skeleton className="h-3 w-3/4" />
            </div>
          ))}
        </div>
      )}

      {clarify && (
        <div
          className="rounded-lg border px-4 py-3"
          style={{ background: 'var(--status-warning-bg)', borderColor: 'var(--status-warning-border)' }}
        >
          <div className="text-sm font-medium" style={{ color: 'var(--status-warning-text)' }}>
            Need a bit more
          </div>
          <div className="mt-1 text-[13px]" style={{ color: 'var(--status-warning-text)', opacity: 0.9 }}>
            {clarify.clarify}
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive-soft px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}
    </div>
  );
}
