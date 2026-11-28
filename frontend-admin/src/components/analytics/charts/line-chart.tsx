"use client";

// DECISION(spec-conflict): AP 12.2.1 names Chart.js; Recharts used per owner request. Swap inside components/analytics/charts only.
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { SeriesPoint } from "@/types/analytics";

export default function DailyLineChart({ points, label, height = 240 }: { points: SeriesPoint[]; label: string; height?: number }) {
  return (
    <div style={{ height }} role="img" aria-label={`${label}: line chart of daily totals`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="#e2e8f0" vertical={false} />
          <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748b" }} tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis tick={{ fontSize: 11, fill: "#64748b" }} tickLine={false} axisLine={false} width={44} />
          <Tooltip
            contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0", fontSize: 12 }}
            // A day the API reported as "fewer than 5" is drawn as 0; the tooltip must not claim zero.
            formatter={(value, name, item) => [(item?.payload as SeriesPoint | undefined)?.floored ? "Fewer than 5" : value, name]}
          />
          <Line type="monotone" dataKey="value" name={label} stroke="#0b1f3a" strokeWidth={2} dot={false} activeDot={{ r: 4, fill: "#f97316" }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
