'use client';

// Screen 5 — supply-side ops dashboard. A pincode × SKU heatmap of predicted
// 48h demand with p10/p90 bands. The aggregation is a deterministic mock
// (labelled Simulated): it stands in for summing real draft baskets +
// stockout probabilities per pincode.
import { useEffect, useMemo, useState } from 'react';
import { api, type ProductLite } from '@/lib/client';
import type { OpsForecast } from '@/core/types';
import { SimulatedLabel } from './chips';

const PINCODES = ['560034', '560001', '560078', '110001'];

export function OpsScreen() {
  const [forecasts, setForecasts] = useState<OpsForecast[]>([]);
  const [catalog, setCatalog] = useState<Map<string, ProductLite> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.getCatalog(), Promise.all(PINCODES.map((p) => api.getForecast(p)))])
      .then(([products, fcs]) => {
        setCatalog(new Map(products.map((p) => [p.product_id, p])));
        setForecasts(fcs);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'failed to load'));
  }, []);

  const { skuOrder, demandByKey, maxExpected } = useMemo(() => {
    const totals = new Map<string, number>();
    const byKey = new Map<string, { expected: number; p10: number; p90: number }>();
    let max = 1;
    for (const fc of forecasts) {
      for (const d of fc.sku_demand) {
        totals.set(d.sku, (totals.get(d.sku) ?? 0) + d.expected_units);
        byKey.set(`${fc.pincode}:${d.sku}`, { expected: d.expected_units, p10: d.p10, p90: d.p90 });
        if (d.expected_units > max) max = d.expected_units;
      }
    }
    const order = [...totals.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([sku]) => sku);
    return { skuOrder: order, demandByKey: byKey, maxExpected: max };
  }, [forecasts]);

  const name = (sku: string) => catalog?.get(sku)?.name ?? sku;

  return (
    <section className="space-y-4">
      <div className="space-y-2">
        <h1 className="text-lg font-semibold tracking-tight">Ops — 48h demand</h1>
        <SimulatedLabel note="aggregation across pincodes" />
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      {forecasts.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-border">
                <th className="p-2 text-left font-medium text-muted-foreground">SKU</th>
                {PINCODES.map((p) => (
                  <th key={p} className="p-2 text-center font-medium tabular-nums text-muted-foreground">
                    {p}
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
                        style={{ backgroundColor: `rgba(50,48,44,${0.03 + 0.17 * ratio})` }}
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
      )}

      <p className="text-[11px] leading-relaxed text-muted-foreground">
        Each cell shows expected units (shade = intensity) with the p10–p90 band below.
        Pre-positioning stock and batching riders against this forward signal is the
        supply-side narrative.
      </p>
    </section>
  );
}
