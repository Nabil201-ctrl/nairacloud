"use client";

import { useMemo } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";

export function ResourceBar({ label, pct, color = "var(--accent)" }: { label: string; pct: number; color?: string }) {
  const safe = Math.max(0, Math.min(100, Math.round(pct)));
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs text-text-muted">
        <span className="font-medium tracking-tight">{label}</span>
        <span className="font-mono text-[11px]">{safe}%</span>
      </div>
      <div role="progressbar" aria-valuenow={safe} aria-valuemin={0} aria-valuemax={100} aria-label={label} className="h-2 overflow-hidden rounded-full bg-surface-hover">
        <div className="h-full rounded-full transition-all duration-500 ease-out" style={{ width: `${safe}%`, background: color }} />
      </div>
    </div>
  );
}

export function UtilizationChart({ data, color }: { data: number[]; color: string }) {
  const chartData = useMemo(() => data.map((value, index) => ({ name: `Sample ${index + 1}`, value })), [data]);
  return (
    <ResponsiveContainer width="100%" height={80}>
      <BarChart data={chartData} layout="vertical" margin={{ top: 5, right: 5, left: 5, bottom: 5 }}>
        <CartesianGrid strokeDasharray="3 3" opacity={0.2} vertical={false} horizontal />
        <XAxis type="number" domain={[0, 100]} tick={false} axisLine={false} />
        <YAxis type="category" dataKey="name" tick={false} axisLine={false} />
        <Tooltip
          contentStyle={{
            background: "var(--surface)",
            border: "1px solid var(--border)",
            borderRadius: "6px",
            color: "var(--text)",
          }}
          label={false}
          formatter={(value: number | undefined) => [`${value ?? 0}%`, "Utilization"]}
        />
        <Bar dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={12}>
          <Cell fill={color} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}