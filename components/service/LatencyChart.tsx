"use client";

import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Cell } from "@/lib/monitoring/health";

const REGION_COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)"];

export interface LatencySeries {
  region: string;
  cells: Cell[];
}

function tickTime(iso: string, hours: number): string {
  const d = new Date(iso);
  return hours > 48
    ? d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })
    : d.toISOString().slice(11, 16);
}

/** Average latency of successful checks per bucket, one line per probe region. */
export function LatencyChart({ series, hours }: { series: LatencySeries[]; hours: number }) {
  if (series.length === 0 || series.every((s) => s.cells.every((c) => c.latency === null))) {
    return <p className="py-10 text-center text-sm text-muted-foreground">No latency data in this period yet.</p>;
  }
  const data = series[0].cells.map((c, i) => {
    const row: Record<string, string | number | null> = { from: c.from };
    for (const s of series) row[s.region] = s.cells[i]?.latency ?? null;
    return row;
  });
  return (
    <div className="h-48 w-full" aria-label="Latency chart">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
          <XAxis
            dataKey="from"
            tickFormatter={(v: string) => tickTime(v, hours)}
            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
            axisLine={{ stroke: "var(--border)" }}
            tickLine={false}
            minTickGap={40}
          />
          <YAxis
            unit=" ms"
            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={64}
          />
          <Tooltip
            contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 0, fontSize: 12 }}
            labelFormatter={(v) => `${new Date(String(v)).toUTCString().slice(5, 22)} UTC`}
            formatter={(v) => [`${v} ms`]}
          />
          {series.map((s, i) => (
            <Line
              key={s.region}
              type="monotone"
              dataKey={s.region}
              name={s.region}
              stroke={REGION_COLORS[i % REGION_COLORS.length]}
              strokeWidth={1.5}
              dot={false}
              connectNulls
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
