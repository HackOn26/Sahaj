'use client';

// Earned autopilot. Each category climbs the autonomy ladder (off → suggest →
// prefill) only once the engine has EARNED trust there — a regular cadence over
// enough repeat buys. Irregular categories get nudged back down. Every ladder
// move is an explicit one-tap user action (invariant #6: the constitution is
// never mutated by a model or background job).
import { useEffect, useState } from 'react';
import { Lock, ShieldCheck, TrendingDown, TrendingUp } from 'lucide-react';
import { api, type AutopilotTrust } from '@/lib/client';

type Level = 'off' | 'suggest' | 'prefill';

const LEVEL_LABEL: Record<Level, string> = { off: 'Off', suggest: 'Suggest', prefill: 'Auto-fill' };

function levelPill(level: Level): string {
  if (level === 'prefill') return 'bg-foreground text-background';
  if (level === 'suggest') return 'bg-muted text-foreground';
  return 'bg-muted text-muted-foreground';
}

export function AutopilotCard() {
  const [trust, setTrust] = useState<AutopilotTrust[] | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .getAutopilot()
      .then((r) => !cancelled && setTrust(r.trust))
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, []);

  async function graduate(row: AutopilotTrust) {
    setBusy(row.category);
    try {
      await api.graduateAutopilot(row.category, row.recommended_level);
      // Reflect the applied move locally: it's now the current level, held.
      setTrust((prev) =>
        (prev ?? []).map((t) =>
          t.category === row.category ? { ...t, current_level: row.recommended_level, status: 'hold' } : t,
        ),
      );
    } catch {
      // Leave the row actionable; a transient failure shouldn't lie about state.
    } finally {
      setBusy(null);
    }
  }

  const actionable = (trust ?? []).filter((t) => t.status !== 'hold');
  const settled = (trust ?? []).filter((t) => t.status === 'hold');

  return (
    <div className="rounded-lg border border-border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-2">
        <span className="grid h-7 w-7 place-items-center rounded-md bg-muted text-foreground">
          <ShieldCheck className="h-4 w-4" />
        </span>
        <div>
          <div className="text-sm font-semibold leading-none">Earned autopilot</div>
          <div className="mt-0.5 text-[11px] uppercase tracking-wide text-muted-foreground">trust, not defaults</div>
        </div>
      </div>

      <p className="mt-3 t-small t-muted">
        A category only graduates to auto-fill once your buying there is regular enough to predict. You approve
        every move — Sahaj never changes your settings on its own.
      </p>

      {error && <p className="mt-3 t-small text-destructive">Could not load autopilot trust.</p>}
      {!trust && !error && <p className="mt-3 t-small t-muted">Scoring your categories…</p>}

      {actionable.length > 0 && (
        <div className="mt-4">
          <div className="t-label">Recommended moves</div>
          <ul className="mt-2 space-y-2.5">
            {actionable.map((t) => (
              <li key={t.category} className="rounded-md border border-border/70 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium capitalize">{t.category.replace(/_/g, ' ')}</span>
                  <span className="flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
                    <span className={`rounded-full px-2 py-0.5 ${levelPill(t.current_level)}`}>
                      {LEVEL_LABEL[t.current_level]}
                    </span>
                    {t.status === 'promote' ? (
                      <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <TrendingDown className="h-3.5 w-3.5 text-amber-600" />
                    )}
                    <span className={`rounded-full px-2 py-0.5 ${levelPill(t.recommended_level)}`}>
                      {LEVEL_LABEL[t.recommended_level]}
                    </span>
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className={t.status === 'promote' ? 'h-full bg-emerald-500' : 'h-full bg-amber-500'}
                      style={{ width: `${Math.round(t.trust * 100)}%` }}
                    />
                  </div>
                  <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                    {Math.round(t.trust * 100)}% trust
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">{t.rationale}</p>
                  <button
                    type="button"
                    onClick={() => graduate(t)}
                    disabled={busy === t.category}
                    className="shrink-0 rounded-full bg-foreground px-3 py-1 text-xs font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-60"
                  >
                    {busy === t.category
                      ? 'Applying…'
                      : t.status === 'promote'
                        ? `Move to ${LEVEL_LABEL[t.recommended_level]}`
                        : `Back off to ${LEVEL_LABEL[t.recommended_level]}`}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {settled.length > 0 && (
        <div className="mt-4">
          <div className="t-label">Settled</div>
          <ul className="mt-2 space-y-1.5">
            {settled.map((t) => {
              // <3 observed gaps = not enough evidence to score; we're holding the
              // user's current setting, not asserting trust. Say so honestly.
              const learning = t.observations < 3;
              return (
                <li key={t.category} className="flex items-center justify-between gap-2 text-sm">
                  <span className="flex items-center gap-1.5 capitalize text-muted-foreground">
                    {t.current_level === 'off' && <Lock className="h-3 w-3" />}
                    {t.category.replace(/_/g, ' ')}
                  </span>
                  <span className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
                    {learning ? (
                      <span className="not-italic text-muted-foreground/80">still learning</span>
                    ) : (
                      `${Math.round(t.trust * 100)}% trust`
                    )}
                    <span className={`rounded-full px-2 py-0.5 ${levelPill(t.current_level)}`}>
                      {LEVEL_LABEL[t.current_level]}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {trust && actionable.length === 0 && settled.length === 0 && (
        <p className="mt-4 t-small t-muted">Not enough purchase history yet to score autopilot trust.</p>
      )}
    </div>
  );
}
