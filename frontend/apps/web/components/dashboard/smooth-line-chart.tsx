"use client";

import { useMemo } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { cn } from "@nairacloud/ui";

export type ChartPoint = { label: string; value: number; periodStart?: string };

const tooltipStyle = {
  background: "var(--card)",
  border: "1px solid var(--border)",
  borderRadius: 6,
  color: "var(--text)",
  fontSize: 12,
  boxShadow: "none",
} as const;

/** Primary resource chart — CPU / RAM / disk / network use Recharts bars. */
export function SmoothBarChart({
  data,
  height = 180,
  color = "var(--accent)",
  className,
  valueFormatter,
  showAxes = true,
}: {
  data: ChartPoint[];
  height?: number;
  color?: string;
  className?: string;
  valueFormatter?: (v: number) => string;
  showAxes?: boolean;
}) {
  // Only an empty timeline means "no samples": a series of real 0 values
  // is genuine idle usage and should render as flat bars, not the
  // "No samples" placeholder.
  const empty = data.length === 0;
  const chartData = useMemo(() => data.map((d) => ({ ...d })), [data]);
  // Keep bars readable when many samples are present (instance Metrics).
  const maxBarSize = chartData.length > 40 ? 10 : chartData.length > 20 ? 16 : 36;

  if (empty) {
    return (
      <div
        className={cn("flex items-center justify-center text-[12px] text-text-muted", className)}
        style={{ height }}
      >
        No samples in this range yet.
      </div>
    );
  }

  return (
    <div className={cn("w-full", className)} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={chartData}
          margin={showAxes ? { top: 8, right: 4, left: -18, bottom: 0 } : { top: 4, right: 0, left: 0, bottom: 0 }}
        >
          {showAxes ? <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} /> : null}
          {showAxes ? (
            <XAxis
              dataKey="label"
              tick={{ fill: "var(--text-axis)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              interval="preserveStartEnd"
              minTickGap={28}
            />
          ) : (
            <XAxis dataKey="label" hide />
          )}
          {showAxes ? (
            <YAxis tick={{ fill: "var(--text-axis)", fontSize: 11 }} axisLine={false} tickLine={false} width={40} />
          ) : (
            <YAxis hide domain={[0, "auto"]} />
          )}
          <Tooltip
            cursor={{ fill: "rgba(255,255,255,0.04)" }}
            contentStyle={tooltipStyle}
            labelFormatter={(label, payload) => {
              const start = (payload?.[0]?.payload as ChartPoint | undefined)?.periodStart;
              if (start) {
                const d = new Date(start);
                if (!Number.isNaN(d.getTime())) {
                  return d.toLocaleString(undefined, {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false,
                  });
                }
              }
              return String(label ?? "");
            }}
            formatter={(value) => {
              const n = typeof value === "number" ? value : Number(value ?? 0);
              return [valueFormatter ? valueFormatter(n) : String(n), ""];
            }}
          />
          <Bar
            dataKey="value"
            fill={color}
            radius={[3, 3, 0, 0]}
            maxBarSize={maxBarSize}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SmoothLineChart({
  data,
  height = 180,
  color = "var(--accent)",
  className,
  valueFormatter,
}: {
  data: ChartPoint[];
  height?: number;
  color?: string;
  className?: string;
  valueFormatter?: (v: number) => string;
}) {
  const empty = data.length === 0;

  const chartData = useMemo(() => data.map((d) => ({ ...d })), [data]);

  if (empty) {
    return (
      <div
        className={cn("flex items-center justify-center text-[12px] text-text-muted", className)}
        style={{ height }}
      >
        No samples in this range yet.
      </div>
    );
  }

  return (
    <div className={cn("w-full", className)} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
          <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: "var(--text-axis)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            interval="preserveStartEnd"
            minTickGap={28}
          />
          <YAxis
            tick={{ fill: "var(--text-axis)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={40}
          />
          <Tooltip
            contentStyle={{
              background: "var(--card)",
              border: "1px solid var(--border)",
              borderRadius: 6,
              color: "var(--text)",
              fontSize: 12,
              boxShadow: "none",
            }}
            labelFormatter={() => ""}
            formatter={(value) => {
              const n = typeof value === "number" ? value : Number(value ?? 0);
              return [valueFormatter ? valueFormatter(n) : String(n), ""];
            }}
          />
          <Line
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 3, fill: color, strokeWidth: 0 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Filled area chart — used by instance Metrics and denser usage views. */
export function SmoothAreaChart({
  data,
  height = 180,
  color = "var(--accent)",
  className,
  valueFormatter,
  showAxes = true,
}: {
  data: ChartPoint[];
  height?: number;
  color?: string;
  className?: string;
  valueFormatter?: (v: number) => string;
  showAxes?: boolean;
}) {
  const empty = data.length === 0;
  const gradId = useMemo(
    () => `area-${color.replace(/[^a-zA-Z0-9]/g, "")}-${Math.round(height)}`,
    [color, height],
  );

  if (empty) {
    return (
      <div className={cn("flex items-center justify-center text-[12px] text-text-muted", className)} style={{ height }}>
        No samples in this range yet.
      </div>
    );
  }
  return (
    <div className={cn("w-full", className)} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={showAxes ? { top: 8, right: 4, left: -18, bottom: 0 } : { top: 4, right: 0, left: 0, bottom: 0 }}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          {showAxes ? <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} /> : null}
          {showAxes ? (
            <XAxis
              dataKey="label"
              tick={{ fill: "var(--text-axis)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              interval="preserveStartEnd"
              minTickGap={28}
            />
          ) : (
            <XAxis dataKey="label" hide />
          )}
          {showAxes ? (
            <YAxis tick={{ fill: "var(--text-axis)", fontSize: 11 }} axisLine={false} tickLine={false} width={40} />
          ) : (
            <YAxis hide domain={["dataMin", "auto"]} />
          )}
          <Tooltip
            contentStyle={{
              background: "var(--card)",
              border: "1px solid var(--border)",
              borderRadius: 6,
              color: "var(--text)",
              fontSize: 12,
              boxShadow: "none",
            }}
            labelFormatter={(label) => String(label ?? "")}
            formatter={(value) => {
              const n = typeof value === "number" ? value : Number(value ?? 0);
              return [valueFormatter ? valueFormatter(n) : String(n), ""];
            }}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke={color}
            fill={`url(#${gradId})`}
            strokeWidth={2}
            isAnimationActive={false}
            dot={false}
            activeDot={{ r: 3, fill: color, strokeWidth: 0 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
