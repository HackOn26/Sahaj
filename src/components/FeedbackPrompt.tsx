'use client';

// S7 — quiet post-order feedback. Routes to the existing /api/feedback, which
// produces real avoid/warn rules. No new logic.
import { useState } from 'react';
import { api } from '@/lib/client';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

export function FeedbackPrompt() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const send = async () => {
    if (!text.trim()) return;
    setBusy(true);
    setStatus(null);
    try {
      const r = await api.postFeedback(text);
      if (r.ok && r.rules) {
        setStatus(`Got it — ${r.rules[0]?.reason ?? 'noted'} We won't suggest it again.`);
        setText('');
      } else if (r.parseFailed) {
        setStatus(r.parseFailed.clarify);
      }
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'failed');
    } finally {
      setBusy(false);
    }
  };

  if (status) {
    return <p className="text-xs text-muted-foreground">{status}</p>;
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="rounded text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      >
        Anything wrong with that order?
      </button>
    );
  }

  return (
    <div className="space-y-2">
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="e.g. this bread was stale — never again"
        rows={2}
        autoFocus
      />
      <div className="flex gap-2">
        <Button size="sm" onClick={send} disabled={busy || !text.trim()}>
          Send feedback
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)} disabled={busy}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
