'use client';

// Screen 2 — intent input. A text box, canned example chips, and a reel /
// screenshot upload. On success the draft is persisted server-side and we
// navigate to the basket to review it. A ParseFailed renders an inline clarify
// chip (the LLM never guesses). In mock mode any uploaded image yields the
// seeded biryani extraction.
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client';
import type { ParseFailed } from '@/core/types';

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
      const result = await api.postIntent(body);
      if (result.ok) {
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
    <section className="space-y-5">
      <h1 className="text-xl font-semibold">What do you need?</h1>

      <div className="space-y-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g. Movie night for 6 under ₹800, or doodh khatam"
          rows={3}
          className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
        />
        <button
          onClick={() => submitText(text)}
          disabled={busy || !text.trim()}
          className="rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          Compile to basket
        </button>
      </div>

      <div className="space-y-2">
        <div className="text-xs font-medium uppercase tracking-wide text-stone-400">
          Try an example
        </div>
        <div className="flex flex-wrap gap-2">
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              onClick={() => submitText(ex)}
              disabled={busy}
              className="rounded-full bg-stone-100 px-3 py-1 text-sm text-stone-700 hover:bg-stone-200 disabled:opacity-50"
            >
              {ex}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <div className="text-xs font-medium uppercase tracking-wide text-stone-400">
          Share a recipe reel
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
        <div className="flex gap-2">
          <button
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            className="rounded-lg border border-stone-300 px-4 py-2 text-sm text-stone-700 disabled:opacity-50"
          >
            Upload screenshot
          </button>
          <button
            onClick={() => submit({ image_b64: 'sample-reel', source: 'screenshot' })}
            disabled={busy}
            className="rounded-lg border border-stone-300 px-4 py-2 text-sm text-stone-700 disabled:opacity-50"
          >
            Use sample reel
          </button>
        </div>
        <p className="text-[11px] text-stone-400">
          Mock mode extracts the seeded veg-biryani recipe from any image.
        </p>
      </div>

      {busy && <p className="text-sm text-stone-500">Compiling…</p>}

      {clarify && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          <div className="font-medium">Need a bit more</div>
          <div className="text-xs">{clarify.clarify}</div>
        </div>
      )}

      {error && (
        <div className="rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </div>
      )}
    </section>
  );
}
