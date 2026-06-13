'use client';

// Screen 2 — intent input. A text box, example chips, and a reel/screenshot
// upload. On success the draft is persisted and we move to the basket. A
// ParseFailed renders an inline clarify note (the LLM never guesses).
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client';
import type { ParseFailed } from '@/core/types';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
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
    <section className="space-y-7">
      <div>
        <h1 className="text-lg font-semibold tracking-tight">What do you need?</h1>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Type it, pick an example, or share a recipe reel.
        </p>
      </div>

      <div className="space-y-2.5">
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g. Movie night for 6 under ₹800, or doodh khatam"
          rows={3}
        />
        <Button onClick={() => submitText(text)} disabled={busy || !text.trim()}>
          Compile to basket
        </Button>
      </div>

      <div className="space-y-2.5">
        <Label>Examples</Label>
        <div className="flex flex-wrap gap-2">
          {EXAMPLES.map((ex) => (
            <Button key={ex} variant="secondary" size="sm" onClick={() => submitText(ex)} disabled={busy}>
              {ex}
            </Button>
          ))}
        </div>
      </div>

      <div className="space-y-2.5">
        <Label>Recipe reel</Label>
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
          <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={busy}>
            Upload screenshot
          </Button>
          <Button variant="outline" size="sm" onClick={() => submit({ image_b64: 'sample-reel', source: 'screenshot' })} disabled={busy}>
            Use sample reel
          </Button>
        </div>
        <p className="text-[11px] text-muted-foreground">
          Mock mode extracts the seeded veg-biryani recipe from any image.
        </p>
      </div>

      {busy && (
        <div className="space-y-2.5" aria-busy="true" aria-label="Building your basket">
          <p className="text-sm text-muted-foreground">Building your basket…</p>
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-2 rounded-lg border border-border p-3.5">
              <div className="flex items-center justify-between">
                <Skeleton className="h-4 w-2/5" />
                <Skeleton className="h-4 w-10" />
              </div>
              <Skeleton className="h-3 w-1/4" />
              <Skeleton className="h-3 w-3/4" />
            </div>
          ))}
        </div>
      )}

      {clarify && (
        <div className="rounded-md border border-border bg-muted px-3 py-2.5 text-sm">
          <div className="font-medium">Need a bit more</div>
          <div className="mt-0.5 text-xs text-muted-foreground">{clarify.clarify}</div>
        </div>
      )}

      {error && (
        <div className="rounded-md border border-border bg-muted px-3 py-2 text-sm text-destructive">
          {error}
        </div>
      )}
    </section>
  );
}
