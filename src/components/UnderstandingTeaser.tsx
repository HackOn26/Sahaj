'use client';

// A slim landing-page strip that surfaces the understanding engine up front:
// the household's read + how accurate we are, with a jump to the full showcase.
// Keeps the heavy machinery one click away on the very first screen.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Brain } from 'lucide-react';
import { api, type SignalsView } from '@/lib/client';

const LIFE: Record<SignalsView['life_stage']['label'], string> = {
  family_with_kids: 'Family with kids',
  elderly: 'Elderly household',
  student_bachelor: 'Student / bachelor',
  couple: 'Couple',
  single: 'Living solo',
  unknown: 'Still learning you',
};

export function UnderstandingTeaser() {
  const [s, setS] = useState<SignalsView | null>(null);
  useEffect(() => {
    let off = false;
    api.getSignals().then((d) => !off && setS(d)).catch(() => {});
    return () => { off = true; };
  }, []);
  if (!s) return null;

  const accuracy = Math.round((1 - s.preference.regret_rate) * 100);

  return (
    <Link
      href="/insights"
      className="group flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-sm transition-colors hover:border-foreground/25"
      style={{ background: 'linear-gradient(100deg, var(--brand-soft), var(--card) 55%)' }}
    >
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg" style={{ background: 'var(--brand)', color: '#fff' }}>
        <Brain className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold">Swift understands you</span>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--brand-text)' }}>
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-70" style={{ background: 'var(--brand)' }} />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full" style={{ background: 'var(--brand)' }} />
            </span>
            live
          </span>
        </div>
        <div className="truncate text-xs text-muted-foreground">
          {LIFE[s.life_stage.label]} · {accuracy}% accurate · 12 signals × 10 dimensions, reading you as you shop
        </div>
      </div>
      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-foreground">
        See your profile <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}
