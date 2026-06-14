'use client';

// "Intelligence" showcase — surfaces the five shopping-engine algorithms with
// live per-household numbers so a judge can SEE the maths working:
//   reorder-point (safety stock) · pack-right · brand/price elasticity ·
//   households-like-yours · consumption change-point.
import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Boxes,
  Gauge,
  PackageCheck,
  Users,
} from 'lucide-react';
import { api, type IntelligenceReport } from '@/lib/client';

function pct(x: number): string {
  return `${Math.round(x * 100)}%`;
}
function num(x: number, d = 1): string {
  if (!Number.isFinite(x)) return '∞';
  return x.toFixed(d);
}

export function InsightsScreen() {
  const [report, setReport] = useState<IntelligenceReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .getIntelligence()
      .then((r) => !cancelled && setReport(r))
      .catch(() => !cancelled && setError('Could not load insights'));
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    return <p className="t-body t-muted">{error}</p>;
  }
  if (!report) {
    return <p className="t-body t-muted">Crunching your shopping patterns…</p>;
  }

  const reorderNow = report.reorder.filter((r) => r.reorder_now).slice(0, 6);
  const reorderSoon = report.reorder.filter((r) => !r.reorder_now).slice(0, 6);

  return (
    <section className="space-y-5">
      <div>
        <h1 className="t-h1">Intelligence</h1>
        <p className="mt-1 t-body t-muted">
          The maths behind your basket — learned from your orders, computed live for this household.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* 1. Reorder-point / safety stock */}
        <Card icon={<Gauge className="h-4 w-4" />} title="Reorder points" tag="safety-stock science">
          <p className="t-small t-muted">
            We reorder at the level that keeps you at a{' '}
            <span className="font-medium text-foreground">95% never-run-out</span> service level —
            lead-time demand plus a safety buffer of <span className="font-mono">z·σ·√L</span>.
          </p>
          {reorderNow.length > 0 && (
            <div className="mt-3">
              <div className="t-label text-destructive">Reorder now</div>
              <ul className="mt-1.5 space-y-1.5">
                {reorderNow.map((r) => (
                  <li key={r.product_id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate">{r.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                      ~{num(r.days_cover, 0)}d left · ROP {num(r.reorder_point, 2)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {reorderSoon.length > 0 && (
            <div className="mt-3">
              <div className="t-label">Holding above reorder point</div>
              <ul className="mt-1.5 space-y-1.5">
                {reorderSoon.map((r) => (
                  <li key={r.product_id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate text-muted-foreground">{r.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                      ~{num(r.days_cover, 0)}d · buffer {num(r.safety_stock, 2)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>

        {/* 2. Pack-right */}
        <Card icon={<PackageCheck className="h-4 w-4" />} title="Pack-right" tag="waste & trips">
          <p className="t-small t-muted">
            Sizing each pack to your pace — too small means constant reorders, too big means waste.
          </p>
          {report.pack_fit.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">Your pack sizes already match your pace.</p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {report.pack_fit.slice(0, 5).map((p) => (
                <li key={p.product_id} className="text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium">{p.name}</span>
                    <span
                      className={`badge shrink-0 ${
                        p.verdict === 'too_big' ? 'badge-warning' : 'badge-neutral'
                      }`}
                    >
                      {p.verdict === 'too_small' ? 'bigger pack' : 'smaller pack'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">{p.rationale}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* 3. Brand vs price elasticity */}
        <Card icon={<Boxes className="h-4 w-4" />} title="Brand vs price" tag="learned elasticity">
          <p className="t-small t-muted">
            How brand-loyal vs price-flexible you are, per category — so swaps only show where you&apos;re open to them.
          </p>
          <ul className="mt-3 space-y-2">
            {report.elasticity.slice(0, 6).map((e) => (
              <li key={e.category} className="text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="capitalize">{e.category.replace(/_/g, ' ')}</span>
                  <span className="text-xs text-muted-foreground">
                    {e.verdict === 'brand_rigid'
                      ? `loyal to ${e.dominant_brand}`
                      : e.verdict === 'price_flexible'
                        ? 'price-flexible'
                        : 'mixed'}
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full"
                    style={{ width: pct(e.brand_loyalty), background: 'var(--brand)' }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </Card>

        {/* 4. Households like yours */}
        <Card icon={<Users className="h-4 w-4" />} title="Households like yours" tag="cohort recommender">
          <p className="t-small t-muted">
            Staples that similar households (same diet, size, budget) keep stocked — that you don&apos;t buy yet.
          </p>
          {report.recommendations.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">
              Your basket already covers what your cohort keeps stocked.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {report.recommendations.map((r) => (
                <li key={r.category} className="flex items-center justify-between gap-2 text-sm">
                  <span className="capitalize">{r.category.replace(/_/g, ' ')}</span>
                  <span
                    className="rounded-full px-2 py-0.5 text-xs font-medium"
                    style={{ background: 'var(--brand-soft)', color: 'var(--brand-text)' }}
                  >
                    {pct(r.cohort_share)} of similar homes
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* 5. Habit shifts (anomaly) */}
        <Card
          icon={<AlertTriangle className="h-4 w-4" />}
          title="Habit shifts"
          tag="change-point detection"
          className="lg:col-span-2"
        >
          <p className="t-small t-muted">
            We watch for a change in your buying rhythm — guests, a diet change, a festival — and adapt the forecast.
          </p>
          {report.anomalies.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">No unusual shifts — your routine is steady.</p>
          ) : (
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {report.anomalies.map((a) => (
                <li
                  key={a.product_id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm"
                >
                  <span className="truncate">{a.name}</span>
                  <span
                    className={`flex shrink-0 items-center gap-1 text-xs font-medium ${
                      a.direction === 'up' ? 'text-destructive' : 'text-success'
                    }`}
                  >
                    {a.direction === 'up' ? (
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    ) : (
                      <ArrowDownRight className="h-3.5 w-3.5" />
                    )}
                    {a.ratio > 1 ? `${num(a.ratio, 1)}× faster` : `${num(a.ratio, 1)}× slower`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </section>
  );
}

interface CardProps {
  icon: React.ReactNode;
  title: string;
  tag: string;
  className?: string;
  children: React.ReactNode;
}

function Card({ icon, title, tag, className, children }: CardProps) {
  return (
    <div className={`rounded-lg border border-border bg-card p-4 shadow-sm ${className ?? ''}`}>
      <div className="flex items-center gap-2">
        <span className="grid h-7 w-7 place-items-center rounded-md bg-muted text-foreground">{icon}</span>
        <div>
          <div className="text-sm font-semibold leading-none">{title}</div>
          <div className="mt-0.5 text-[11px] uppercase tracking-wide text-muted-foreground">{tag}</div>
        </div>
      </div>
      <div className="mt-3">{children}</div>
    </div>
  );
}
