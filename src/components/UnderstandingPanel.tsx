'use client';

// "What Sahaj understands about you" — surfaces the behavioural signals so the
// system's reading of the household is visible and honest. Everything here is
// derived from how the user actually shops (purchases + in-app reactions), and
// it refreshes as they act. Steady households show their baseline; the reactive
// flags (a habit shift, a hosting spike, a late-night impulse) appear only when
// the behaviour warrants — and we frame them to serve, not exploit.
import { useEffect, useState } from 'react';
import { Brain, Clock, EyeOff, Filter, HeartPulse, Leaf, PartyPopper, Recycle, Sparkles, Target, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { api, type SignalsView } from '@/lib/client';

const LIFE_STAGE_LABEL: Record<SignalsView['life_stage']['label'], string> = {
  family_with_kids: 'Family with kids',
  elderly: 'Elderly household',
  student_bachelor: 'Student / bachelor',
  couple: 'Couple',
  single: 'Living solo',
  unknown: 'Still learning',
};

function pct(x: number): string {
  return `${Math.round(x * 100)}%`;
}

export function UnderstandingPanel() {
  const [s, setS] = useState<SignalsView | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .getSignals()
      .then((d) => !cancelled && setS(d))
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) return null;
  if (!s) return <div className="rounded-lg border border-border bg-card p-4 t-small t-muted">Reading your rhythm…</div>;

  const dietColor =
    s.diet_quality.trend === 'declining'
      ? 'var(--status-warning-text)'
      : s.diet_quality.trend === 'improving'
        ? 'var(--status-success-text)'
        : 'var(--text-secondary)';

  return (
    <div className="rounded-lg border border-border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-2">
        <span className="grid h-7 w-7 place-items-center rounded-md bg-muted text-foreground">
          <Brain className="h-4 w-4" />
        </span>
        <div>
          <div className="text-sm font-semibold leading-none">What Sahaj understands about you</div>
          <div className="mt-0.5 text-[11px] uppercase tracking-wide text-muted-foreground">
            read from how you shop · updates as you act
          </div>
        </div>
      </div>

      {/* Always-on baseline understanding */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Tile label="Household">
          <div className="text-sm font-medium">{LIFE_STAGE_LABEL[s.life_stage.label]}</div>
          {s.life_stage.signals.length > 0 && (
            <div className="mt-0.5 text-xs text-muted-foreground">{s.life_stage.signals.join(' · ')}</div>
          )}
        </Tile>

        <Tile label="Eating">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">{pct(s.diet_quality.fresh_ratio)} fresh</span>
            <span className="inline-flex items-center gap-1 text-xs font-medium" style={{ color: dietColor }}>
              {s.diet_quality.trend === 'declining' ? (
                <TrendingDown className="h-3.5 w-3.5" />
              ) : s.diet_quality.trend === 'improving' ? (
                <TrendingUp className="h-3.5 w-3.5" />
              ) : null}
              {s.diet_quality.trend}
            </span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full" style={{ width: pct(s.diet_quality.fresh_ratio), background: 'var(--status-success-text)' }} />
          </div>
        </Tile>

        <Tile label="Money rhythm">
          <div className="flex items-center gap-1.5 text-sm font-medium">
            <Wallet className="h-3.5 w-3.5 text-muted-foreground" />
            {s.pay_cycle.phase === 'flush' ? 'Start of month' : s.pay_cycle.phase === 'tight' ? 'End of month' : 'Mid-month'}
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            {s.psychometrics.price_sensitivity >= 0.3 ? 'Value-driven · buys below shelf average' : s.pay_cycle.note}
          </div>
        </Tile>

        <Tile label="How you decide">
          <div className="text-sm font-medium capitalize">{s.decision.mode.replace('_', ' ')}</div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            {s.psychometrics.impulsivity >= 0.5 ? 'Impulse-led' : 'Planned'} · {pct(s.psychometrics.routine_ratio)} routine ·{' '}
            {Math.round(s.decision.explorer_score * 100)}% new picks
          </div>
          {s.preference.regret_rate > 0 && (
            <div className="mt-1 text-xs text-muted-foreground">
              We get it right {pct(1 - s.preference.regret_rate)} of the time — and learn from the rest
            </div>
          )}
        </Tile>
      </div>

      {/* Reactive flags — only shown when the behaviour warrants */}
      {(s.transition || s.event_spike || s.illness || s.trade_down || s.stress_buy || s.preference.suppressed.length > 0 ||
        s.psychometrics.intention_behaviour_gap >= 0.15 || s.psychometrics.decision_fatigue >= 0.5 ||
        s.psychometrics.effort_preference >= 0.5 || s.psychometrics.waste_sensitivity >= 0.5 ||
        s.psychometrics.mission_ratio >= 0.3) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {s.psychometrics.mission_ratio >= 0.3 && (
            <Flag icon={<Target className="h-3.5 w-3.5" />}>
              You shop with a goal — recipes & intent are your lane
            </Flag>
          )}
          {s.psychometrics.intention_behaviour_gap >= 0.15 && (
            <Flag icon={<Leaf className="h-3.5 w-3.5" />}>
              You reach for fresh more than it reaches your basket — we’ll keep an easy win handy
            </Flag>
          )}
          {s.psychometrics.effort_preference >= 0.5 && (
            <Flag icon={<Clock className="h-3.5 w-3.5" />}>
              Busy week — quick, low-effort picks up top
            </Flag>
          )}
          {s.psychometrics.waste_sensitivity >= 0.5 && (
            <Flag icon={<Recycle className="h-3.5 w-3.5" />}>
              Careful about waste — we’ll lean to less perishable
            </Flag>
          )}
          {s.psychometrics.decision_fatigue >= 0.5 && (
            <Flag icon={<Filter className="h-3.5 w-3.5" />}>
              Lots of back-and-forth lately — we’ve trimmed to fewer, surer picks
            </Flag>
          )}
          {s.transition && (
            <Flag icon={s.transition.direction === 'grew' ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}>
              Household may have {s.transition.direction === 'grew' ? 'grown' : 'shrunk'} — {s.transition.evidence.join(', ')} shifted
            </Flag>
          )}
          {s.event_spike && (
            <Flag icon={<PartyPopper className="h-3.5 w-3.5" />}>
              Looks like you hosted {s.event_spike.days_ago}d ago — kept as a one-off, not your new normal
            </Flag>
          )}
          {s.illness && (
            <Flag icon={<HeartPulse className="h-3.5 w-3.5" />}>Someone may be unwell — recovery essentials on hand</Flag>
          )}
          {s.trade_down && (
            <Flag icon={<Wallet className="h-3.5 w-3.5" />}>
              Tightening up ({pct(s.trade_down.drop_pct)} lower) — we’ll surface value, not upsells
            </Flag>
          )}
          {s.stress_buy && (
            <Flag icon={<Sparkles className="h-3.5 w-3.5" />}>
              A late-night treat — noted as a one-off, we won’t push more
            </Flag>
          )}
          {s.preference.suppressed.length > 0 && (
            <Flag icon={<EyeOff className="h-3.5 w-3.5" />}>
              {s.preference.suppressed.length} thing{s.preference.suppressed.length === 1 ? '' : 's'} you didn’t want — pulled from your feed
            </Flag>
          )}
        </div>
      )}

      {(s.attributions.length > 0 || Object.keys(s.psychometrics.beneficiary_mix).length > 0) && (
        <div className="mt-3">
          <div className="t-label">Who it’s for</div>
          {Object.keys(s.psychometrics.beneficiary_mix).length > 0 && (
            <div className="mt-1 text-xs text-muted-foreground">
              {Object.entries(s.psychometrics.beneficiary_mix)
                .sort((a, b) => b[1] - a[1])
                .map(([who, share]) => `${pct(share)} ${who}`)
                .join(' · ')}
            </div>
          )}
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {s.attributions.slice(0, 6).map((a) => (
              <span key={a.category} className="rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground">
                <span className="capitalize">{a.category}</span> · {a.for}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Tile({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-md border border-border/70 p-3">
      <div className="t-label">{label}</div>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}

function Flag({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary px-2.5 py-1 text-xs text-foreground">
      <span className="text-muted-foreground">{icon}</span>
      {children}
    </span>
  );
}
