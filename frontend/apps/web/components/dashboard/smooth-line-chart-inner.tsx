"use client";

import { memo, useId, useMemo } from "react";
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

const GRID_STROKE = "var(--border-faint)";
const AXIS_FILL = "var(--text-axis)";
const CURSOR_FILL = "var(--surface-hover)";

const tooltipStyle = {
  background: "var(--card)",
  border: "1px solid var(--border)",
  borderRadius: 6,
  color: "var(--text)",
  fontSize: 12,
  boxShadow: "none",
} as const;

const tickStyle = { fill: AXIS_FILL, fontSize: 11 } as const;

function compactTick(value: number): string {
  const n = Number(value ?? 0);
  if (Math.abs(n) >= 1_000_000) return `${Math.round(n / 100_000) / 10}M`;
  if (Math.abs(n) >= 1000) return `${Math.round(n / 100) / 10}k`;
  return String(n);
}

function tooltipLabel(label: unknown, payload: readonly { payload?: ChartPoint }[] | undefined): string {
  const start = payload?.[0]?.payload?.periodStart;
  if (start) {
    const d = new Date(start);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
    }
  }
  return String(label ?? "");
}

type ChartProps = {
  data: ChartPoint[];
  height?: number;
  color?: string;
  className?: string | undefined;
  valueFormatter?: ((v: number) => string) | undefined;
  axisFormatter?: ((v: number) => string) | undefined;
  yMax?: number | undefined;
  emptyFrame?: boolean | undefined;
};

function EmptyChart({ height, className }: { height: number; className?: string | undefined }) {
  return (
    <div
      className={cn("flex items-center justify-center text-[12px] text-text-muted", className)}
      style={{ height }}
    >
      No samples in this range yet.
    </div>
  );
}

/** Primary resource chart — CPU / RAM / disk / network use Recharts bars. */
const SmoothBarChartInner = ({
  data,
  height = 180,
  color = "var(--accent)",
  className,
  valueFormatter,
  axisFormatter = compactTick,
  yMax,
  emptyFrame = false,
  showAxes = true,
}: ChartProps & { showAxes?: boolean }) => {
  // Only an empty timeline means "no samples": a series of real 0 values
  // is genuine idle usage and should render as flat bars, not the
  // "No samples" placeholder.
  const gridId = `bar-${useId().replace(/:/g, "")}`;
  const chartData = useMemo(() => data.map((d) => ({ ...d })), [data]);
  // Keep bars readable when many samples are present (instance Metrics).
  const maxBarSize = chartData.length > 40 ? 10 : chartData.length > 20 ? 16 : 36;

  if (chartData.length === 0 && !emptyFrame) return <EmptyChart height={height} className={className} />;

  return (
    <div className={cn("w-full", className)} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={chartData}
          margin={showAxes ? { top: 8, right: 4, left: -18, bottom: 0 } : { top: 4, right: 0, left: 0, bottom: 0 }}
        >
          <defs>
            <linearGradient id={gridId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.95} />
              <stop offset="100%" stopColor={color} stopOpacity={0.55} />
            </linearGradient>
          </defs>
          {showAxes ? <CartesianGrid stroke={GRID_STROKE} vertical={false} /> : null}
          {showAxes ? (
            <XAxis
              dataKey="label"
              tick={tickStyle}
              axisLine={false}
              tickLine={false}
              interval="preserveStartEnd"
              minTickGap={28}
              tickMargin={8}
            />
          ) : (
            <XAxis dataKey="label" hide />
          )}
          {showAxes ? (
            <YAxis
              tick={tickStyle}
              axisLine={false}
              tickLine={false}
              width={44}
              tickFormatter={axisFormatter}
              domain={[0, yMax ?? (emptyFrame && chartData.length === 0 ? 100 : "auto")]}
            />
          ) : (
            <YAxis hide domain={[0, yMax ?? (emptyFrame && chartData.length === 0 ? 100 : "auto")]} />
          )}
          <Tooltip
            cursor={{ fill: CURSOR_FILL }}
            contentStyle={tooltipStyle}
            labelFormatter={tooltipLabel}
            formatter={(value) => {
              const n = typeof value === "number" ? value : Number(value ?? 0);
              return [valueFormatter ? valueFormatter(n) : String(n), ""];
            }}
          />
          <Bar
            dataKey="value"
            fill={`url(#${gridId})`}
            radius={[3, 3, 0, 0]}
            maxBarSize={maxBarSize}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export const SmoothBarChart = memo(SmoothBarChartInner);

const SmoothLineChartInner = ({
  data,
  height = 180,
  color = "var(--accent)",
  className,
  valueFormatter,
  axisFormatter = compactTick,
  yMax,
  emptyFrame = false,
}: ChartProps) => {
  const chartData = useMemo(() => data.map((d) => ({ ...d })), [data]);
  if (chartData.length === 0 && !emptyFrame) return <EmptyChart height={height} className={className} />;

  return (
    <div className={cn("w-full", className)} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
          <CartesianGrid stroke={GRID_STROKE} vertical={false} />
          <XAxis
            dataKey="label"
            tick={tickStyle}
            axisLine={false}
            tickLine={false}
            interval="preserveStartEnd"
            minTickGap={28}
            tickMargin={8}
          />
          <YAxis
            tick={tickStyle}
            axisLine={false}
            tickLine={false}
            width={44}
            tickFormatter={axisFormatter}
            domain={[0, yMax ?? (emptyFrame && chartData.length === 0 ? 100 : "auto")]}
          />
          <Tooltip
            cursor={{ stroke: GRID_STROKE }}
            contentStyle={tooltipStyle}
            labelFormatter={tooltipLabel}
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
            strokeLinecap="round"
            strokeLinejoin="round"
            dot={false}
            activeDot={{ r: 3, fill: color, strokeWidth: 0 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};

export const SmoothLineChart = memo(SmoothLineChartInner);

/** Filled area chart — used by instance Metrics and denser usage views. */
const SmoothAreaChartInner = ({
  data,
  height = 180,
  color = "var(--accent)",
  className,
  valueFormatter,
  axisFormatter = compactTick,
  yMax,
  emptyFrame = false,
  showAxes = true,
}: ChartProps & { showAxes?: boolean }) => {
  const gradientId = `area-${useId().replace(/:/g, "")}`;
  const chartData = useMemo(() => data.map((d) => ({ ...d })), [data]);
  if (chartData.length === 0 && !emptyFrame) return <EmptyChart height={height} className={className} />;

  return (
    <div className={cn("w-full", className)} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={chartData}
          margin={showAxes ? { top: 8, right: 4, left: -18, bottom: 0 } : { top: 4, right: 0, left: 0, bottom: 0 }}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.3} />
              <stop offset="100%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          {showAxes ? <CartesianGrid stroke={GRID_STROKE} vertical={false} /> : null}
          {showAxes ? (
            <XAxis
              dataKey="label"
              tick={tickStyle}
              axisLine={false}
              tickLine={false}
              interval="preserveStartEnd"
              minTickGap={28}
              tickMargin={8}
            />
          ) : (
            <XAxis dataKey="label" hide />
          )}
          {showAxes ? (
            <YAxis
              tick={tickStyle}
              axisLine={false}
              tickLine={false}
              width={44}
              tickFormatter={axisFormatter}
              domain={[0, yMax ?? (emptyFrame && chartData.length === 0 ? 100 : "auto")]}
            />
          ) : (
            <YAxis hide domain={[0, yMax ?? (emptyFrame && chartData.length === 0 ? 100 : "auto")]} />
          )}
          <Tooltip
            cursor={{ stroke: GRID_STROKE }}
            contentStyle={tooltipStyle}
            labelFormatter={tooltipLabel}
            formatter={(value) => {
              const n = typeof value === "number" ? value : Number(value ?? 0);
              return [valueFormatter ? valueFormatter(n) : String(n), ""];
            }}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke={color}
            fill={`url(#${gradientId})`}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            isAnimationActive={false}
            dot={false}
            activeDot={{ r: 3, fill: color, strokeWidth: 0 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

export const SmoothAreaChart = memo(SmoothAreaChartInner);
