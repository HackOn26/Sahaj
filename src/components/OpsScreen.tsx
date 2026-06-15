'use client';

// Screen 5 — supply-side ops dashboard. Four panels over the (mock,
// deterministic) OpsForecast: a demand bar chart, the pincode × SKU demand
// heatmap with p10–p90 bands, a rider-batching estimate, and a society-batching
// window. Everything is computed from the forecast or labelled a projection —
// no fabricated real metrics.
import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { api, type ProductLite } from '@/lib/client';
import type { OpsForecast } from '@/core/types';
import { SimulatedLabel } from './chips';
import type { DemandBar } from './OpsDemandChart';

const PINCODES = ['560034', '560001', '560078', '110001'];

// Rider/society batching projection constants.
const FLEX_SHARE = 0.3; // share of demand with flexible delivery windows
const ORDERS_PER_ROUTE = 8;
const SAVING_PER_ROUTE_INR = 25;

// recharts is browser-only (ResizeObserver) — lazy-load it with SSR disabled so
// the production build never tries to render the chart on the server.
const OpsDemandChart = dynamic(() => import('./OpsDemandChart'), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse rounded-md bg-muted" />,
});

interface SocietyRow {
  pincode: string;
  pending: number;
  batchRoutes: number;
  saving: number;
}

// Each household sits in a served pincode — its "home area" — so the supply view
// orients around the active household. The seeded personas are spread across the
// areas; any other household falls back to a deterministic hash.
const HOME_PINCODE: Record<string, string> = {
  home_001: '560034',
  home_priya: '560001',
  home_verma: '560078',
  home_arjun: '110001',
  home_elders: '560034',
};
function homePincodeFor(householdId: string): string {
  const fixed = HOME_PINCODE[householdId];
  if (fixed) return fixed;
  let h = 0;
  for (const c of householdId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PINCODES[h % PINCODES.length] ?? '560034';
}

export function OpsScreen() {
  const [forecasts, setForecasts] = useState<OpsForecast[]>([]);
  const [catalog, setCatalog] = useState<Map<string, ProductLite> | null>(null);
  const [homePincode, setHomePincode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.getCatalog(), api.getHousehold(), Promise.all(PINCODES.map((p) => api.getForecast(p)))])
      .then(([products, household, fcs]) => {
        setCatalog(new Map(products.map((p) => [p.product_id, p])));
        setHomePincode(homePincodeFor(household.profile.household_id));
        setForecasts(fcs);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'failed to load'));
  }, []);

  const name = (sku: string) => catalog?.get(sku)?.name ?? sku;

  const { skuOrder, demandByKey, maxExpected, barData, batching, society } = useMemo(() => {
    const totalsExpected = new Map<string, number>();
    const totalsSpread = new Map<string, number>();
    const byKey = new Map<string, { expected: number; p10: number; p90: number }>();
    const perPincodeExpected = new Map<string, number>();
    let max = 1;
    for (const fc of forecasts) {
      let pinTotal = 0;
      for (const d of fc.sku_demand) {
        totalsExpected.set(d.sku, (totalsExpected.get(d.sku) ?? 0) + d.expected_units);
        totalsSpread.set(d.sku, (totalsSpread.get(d.sku) ?? 0) + (d.p90 - d.p10));
        byKey.set(`${fc.pincode}:${d.sku}`, { expected: d.expected_units, p10: d.p10, p90: d.p90 });
        if (d.expected_units > max) max = d.expected_units;
        pinTotal += d.expected_units;
      }
      perPincodeExpected.set(fc.pincode, pinTotal);
    }
    const order = [...totalsExpected.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([sku]) => sku);

    const maxSpread = Math.max(1, ...[...totalsSpread.values()]);
    const bars: DemandBar[] = order.slice(0, 10).map((sku) => {
      const full = catalog?.get(sku)?.name ?? sku;
      return {
        sku,
        label: full.length > 14 ? `${full.slice(0, 14)}…` : full,
        expected: totalsExpected.get(sku) ?? 0,
        spreadRatio: (totalsSpread.get(sku) ?? 0) / maxSpread,
      };
    });

    // Rider-batching projection from the real forecast totals.
    const totalDemand = [...totalsExpected.values()].reduce((s, v) => s + v, 0);
    const flexible = Math.round(totalDemand * FLEX_SHARE);
    const routes = Math.max(1, Math.ceil(flexible / ORDERS_PER_ROUTE));
    const saving = Math.max(0, (flexible - routes) * SAVING_PER_ROUTE_INR);

    // Per-pincode society-batching window (projection).
    const soc: SocietyRow[] = [...perPincodeExpected.entries()].slice(0, 4).map(([pincode, exp]) => {
      const pending = Math.max(1, Math.round(exp * FLEX_SHARE));
      const batchRoutes = Math.max(1, Math.ceil(pending / ORDERS_PER_ROUTE));
      return {
        pincode,
        pending,
        batchRoutes,
        saving: Math.max(0, (pending - batchRoutes) * SAVING_PER_ROUTE_INR),
      };
    });

    return {
      skuOrder: order,
      demandByKey: byKey,
      maxExpected: max,
      barData: bars,
      batching: { flexible, routes, saving },
      society: soc,
    };
  }, [forecasts, catalog]);

  return (
    <section className="flex flex-col gap-6">
      {/* Page header */}
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="t-h1">Supply ops — 48h demand</h1>
          <SimulatedLabel note="mock forecast / projection" />
        </div>
        <p className="mt-1 t-body t-muted">
          The dark-store view, not your basket. It predicts the next 48 hours of demand across{' '}
          <em>all</em> households in each area, so stores pre-stock the right SKUs and pool deliveries.
          Numbers are the same whichever household you&apos;re signed in as — this is market demand, not
          personal.
        </p>
        {homePincode && (
          <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 t-small">
            <span className="h-2 w-2 rounded-full" style={{ background: 'var(--brand)' }} aria-hidden />
            <span className="text-muted-foreground">Your household&apos;s area:</span>
            <span className="font-semibold tabular-nums text-foreground">{homePincode}</span>
            <span className="text-muted-foreground">· highlighted below</span>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive-soft px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {forecasts.length > 0 && (
        <>
          {/* Panel 1 — demand bar chart */}
          <div className="swiss-card flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="t-h3">Top 10 SKUs by expected demand</div>
              <SimulatedLabel />
            </div>
            <div className="h-64 w-full">
              <OpsDemandChart data={barData} />
            </div>
            <div className="flex flex-wrap items-center gap-4 t-small t-muted">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: '#2563EB' }} aria-hidden />
                tight forecast band
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: '#D97706' }} aria-hidden />
                wide band (more uncertain)
              </span>
            </div>
          </div>

          {/* Panel 2 — pincode × SKU heatmap */}
          <div className="swiss-card flex flex-col gap-3">
            <div className="t-h3">Pincode × SKU demand</div>
            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border">
                    <th className="p-2 text-left font-medium text-muted-foreground">SKU</th>
                    {PINCODES.map((p) => (
                      <th
                        key={p}
                        className={`p-2 text-center font-medium tabular-nums ${
                          p === homePincode ? 'text-foreground' : 'text-muted-foreground'
                        }`}
                        style={p === homePincode ? { background: 'var(--brand-soft)' } : undefined}
                      >
                        {p}
                        {p === homePincode && <span className="ml-1" style={{ color: 'var(--brand)' }}>★</span>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {skuOrder.map((sku) => (
                    <tr key={sku} className="border-b border-border last:border-0">
                      <td className="max-w-[120px] truncate p-2 text-foreground" title={name(sku)}>
                        {name(sku)}
                      </td>
                      {PINCODES.map((p) => {
                        const cell = demandByKey.get(`${p}:${sku}`);
                        const ratio = cell ? cell.expected / maxExpected : 0;
                        return (
                          <td
                            key={p}
                            className="p-2 text-center align-middle"
                            style={{ backgroundColor: `rgba(37,99,235,${0.05 + 0.30 * ratio})` }}
                            title={cell ? `p10 ${cell.p10} · p90 ${cell.p90}` : ''}
                          >
                            <div className="font-medium tabular-nums text-foreground">{cell?.expected ?? 0}</div>
                            <div className="text-[10px] tabular-nums text-muted-foreground">
                              {cell ? `${cell.p10}–${cell.p90}` : ''}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center gap-2 t-small t-muted">
              <span>Lower</span>
              <span
                className="h-2.5 w-10 rounded-sm"
                style={{ background: 'linear-gradient(90deg, rgba(37,99,235,0.06), rgba(37,99,235,0.35))' }}
                aria-hidden
              />
              <span>Higher expected demand · p10–p90 band below each cell</span>
            </div>
          </div>

          {/* Panel 3 — rider-batching estimate */}
          <div className="swiss-card flex flex-col gap-3">
            <div className="t-h3">Rider-batching estimate</div>
            <div className="grid grid-cols-3 gap-3">
              <Stat label="Flexible orders" value={batching.flexible.toLocaleString('en-IN')} />
              <Stat label="Batch routes" value={batching.routes.toLocaleString('en-IN')} />
              <Stat label="Projected saving" value={`₹${batching.saving.toLocaleString('en-IN')}`} accent />
            </div>
            <p className="t-small t-muted">
              ~{Math.round(FLEX_SHARE * 100)}% of forecast demand has flexible delivery windows. Pooling
              those into {batching.routes} batch routes saves an estimated ₹{SAVING_PER_ROUTE_INR}/route
              versus individual drops.
            </p>
            <SimulatedLabel note="projection from forecast demand" />
          </div>

          {/* Panel 4 — society-batching window */}
          <div className="swiss-card flex flex-col gap-3">
            <div className="t-h3">Society batching — 48h window</div>
            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="p-2 text-left font-medium">Pincode</th>
                    <th className="p-2 text-right font-medium">Pending orders</th>
                    <th className="p-2 text-right font-medium">Batch routes</th>
                    <th className="p-2 text-right font-medium">Pooled saving</th>
                  </tr>
                </thead>
                <tbody>
                  {society.map((row) => (
                    <tr
                      key={row.pincode}
                      className="border-b border-border last:border-0"
                      style={row.pincode === homePincode ? { background: 'var(--brand-soft)' } : undefined}
                    >
                      <td className="p-2 tabular-nums text-foreground">
                        {row.pincode}
                        {row.pincode === homePincode && (
                          <span className="ml-1.5 text-[10px] font-semibold" style={{ color: 'var(--brand)' }}>
                            YOUR AREA
                          </span>
                        )}
                      </td>
                      <td className="p-2 text-right tabular-nums text-foreground">{row.pending}</td>
                      <td className="p-2 text-right tabular-nums text-foreground">{row.batchRoutes}</td>
                      <td className="p-2 text-right font-medium tabular-nums text-success">
                        ₹{row.saving.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <SimulatedLabel note="pooled-delivery projection" />
          </div>
        </>
      )}
    </section>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="rounded-md border border-border bg-muted/40 p-3">
      <div className="t-label">{label}</div>
      <div className={`mt-1 text-lg font-semibold tabular-nums ${accent ? 'text-success' : 'text-foreground'}`}>
        {value}
      </div>
    </div>
  );
}
