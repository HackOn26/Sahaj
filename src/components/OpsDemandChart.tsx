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

// Forecast-uncertainty colour: tight p90−p10 band = ink, wide band = amber.
// Tones drawn from the current theme (foreground #18181B, warning #8A5A12).
function spreadColor(ratio: number): string {
  if (ratio > 0.66) return '#D97706';
  if (ratio > 0.33) return '#B45309';
  return '#18181B';
}

export default function OpsDemandChart({ data }: { data: DemandBar[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16, top: 4, bottom: 4 }}>
        <XAxis type="number" tick={{ fontSize: 10, fill: '#57575E' }} stroke="#E8E8E4" />
        <YAxis
          type="category"
          dataKey="label"
          width={92}
          tick={{ fontSize: 10, fill: '#57575E' }}
          stroke="#E8E8E4"
        />
        <Tooltip
          cursor={{ fill: 'rgba(24,24,27,0.05)' }}
          contentStyle={{ fontSize: 11, borderRadius: 8, border: '1px solid #E8E8E4' }}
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
