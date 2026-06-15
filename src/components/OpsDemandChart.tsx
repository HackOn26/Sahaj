'use client';

// Recharts demand bar chart for the ops dashboard, split into its own module so
// it can be lazy-loaded with next/dynamic({ ssr: false }) — recharts touches
// browser-only APIs (ResizeObserver) and must not render during SSR.
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export interface DemandBar {
  sku: string;
  label: string;
  expected: number;
  spreadRatio: number;
}

// Forecast-uncertainty colour (Electric Royal): a tight p90−p10 band reads as
// confident royal; a wide, uncertain band escalates to amber so it stands out.
function spreadColor(ratio: number): string {
  if (ratio > 0.66) return '#B45309'; // widest band — most uncertain
  if (ratio > 0.33) return '#D97706'; // amber — elevated uncertainty
  return '#2563EB'; // royal — tight, confident forecast
}

export default function OpsDemandChart({ data }: { data: DemandBar[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16, top: 4, bottom: 4 }}>
        <XAxis type="number" tick={{ fontSize: 10, fill: '#64748B' }} stroke="#E2E8F0" />
        <YAxis
          type="category"
          dataKey="label"
          width={92}
          tick={{ fontSize: 10, fill: '#64748B' }}
          stroke="#E2E8F0"
        />
        <Tooltip
          cursor={{ fill: 'rgba(37,99,235,0.06)' }}
          contentStyle={{ fontSize: 11, borderRadius: 8, border: '1px solid #E2E8F0' }}
          formatter={(value: unknown) => [`${value} units`, 'Expected (48h)']}
        />
        <Bar dataKey="expected" radius={[0, 3, 3, 0]}>
          {data.map((d) => (
            <Cell key={d.sku} fill={spreadColor(d.spreadRatio)} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
