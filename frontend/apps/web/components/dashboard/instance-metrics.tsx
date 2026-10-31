"use client";

import Link from "next/link";
import { memo, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { DashCard } from "./dash-card";
import { SegmentedControl } from "./segmented-control";
import { SmoothAreaChart, type ChartPoint } from "./smooth-line-chart";

/** Raw sample returned by `GET /v1/instances/:id/metrics`. */
export type InstanceMetricPoint = {
  timestamp: string;
  cpuPct: number;
  ramMb: number;
  diskGb: number;
  networkMb: number;
};

/** Minimal instance shape the selector needs. */
export type MetricInstanceOption = {
  id: string;
  hostname: string;
  plan: string;
  cpu: number;
  ramMb: number;
};

type Range = "1h" | "24h" | "7d";

const RANGES: { value: Range; label: string }[] = [
  { value: "1h", label: "1H" },
  { value: "24h", label: "24H" },
  { value: "7d", label: "7D" },
];

function downsamplePoints(points: InstanceMetricPoint[], max = 80): InstanceMetricPoint[] {
  if (points.length <= max) return points;
  const out: InstanceMetricPoint[] = [];
  const step = (points.length - 1) / (max - 1);
  for (let i = 0; i < max; i++) {
    out.push(points[Math.round(i * step)]!);
  }
  return out;
}

function formatMetricTick(iso: string, range: Range): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  if (range === "7d") {
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }
  return d.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function peak(points: number[]): number {
  return points.reduce((a, b) => Math.max(a, b), 0);
}

function formatPeak(value: number, unit: "MB" | "GB"): string {
  if (unit === "MB" && value >= 1024) return `${(value / 1024).toFixed(1)} GB`;
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${unit}`;
}

const MetricChartCardInner = ({
  label,
  peakLabel,
  color,
  data,
  valueFormatter,
  yMax,
}: {
  label: string;
  peakLabel: string;
  color: string;
  data: ChartPoint[];
  valueFormatter: (v: number) => string;
  yMax?: number | undefined;
}) => (
    <DashCard padding={false} className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-border-faint px-4 py-3">
        <span className="text-sm font-medium text-text">{label}</span>
        <span className="font-mono text-xs text-text-muted">Peak: {peakLabel}</span>
      </div>
      <div className="bg-bg/40 px-2 pb-2 pt-3">
        <SmoothAreaChart data={data} height={120} color={color} valueFormatter={valueFormatter} yMax={yMax} showAxes />
      </div>
    </DashCard>
  );

export const MetricChartCard = memo(MetricChartCardInner);

/**
 * Per-instance live resource metrics (CPU / memory / disk / network).
 *
 * Moved off the instance detail page's "Metrics" tab so every usage metric
 * lives on the Usage page. Polls every 15s to match the agent sample cadence.
 */
export function InstanceMetricsPanel({
  instances,
  loading = false,
}: {
  instances: MetricInstanceOption[];
  loading?: boolean;
}) {
  const [instanceId, setInstanceId] = useState<string>("");
  const [range, setRange] = useState<Range>("24h");
  const [points, setPoints] = useState<InstanceMetricPoint[]>([]);
  const [metricsLoading, setMetricsLoading] = useState(true);

  // Default to the first instance, and recover if the selection disappears.
  useEffect(() => {
    if (instances.length === 0) return;
    if (!instances.some((i) => i.id === instanceId)) {
      setInstanceId(instances[0]!.id);
    }
  }, [instances, instanceId]);

  const selected = instances.find((i) => i.id === instanceId) ?? null;

  useEffect(() => {
    if (!instanceId) {
      setPoints([]);
      return;
    }
    let cancelled = false;
    const load = async (quiet: boolean) => {
      if (!quiet) setMetricsLoading(true);
      try {
        const data = (await api().get(
          `/v1/instances/${instanceId}/metrics?range=${range}`,
        )) as { range: string; points: InstanceMetricPoint[] };
        if (!cancelled) {
          setPoints(Array.isArray(data.points) ? data.points : []);
          if (!quiet) setMetricsLoading(false);
        }
      } catch {
        if (!cancelled && !quiet) {
          setPoints([]);
          toast.error("Failed to load metrics");
          setMetricsLoading(false);
        }
      }
    };
    void load(false);
    const timer = window.setInterval(() => void load(true), 15_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [instanceId, range]);

  const sampled = useMemo(() => downsamplePoints(points), [points]);

  const series = useMemo(() => {
    const toChart = (sel: (p: InstanceMetricPoint) => number): ChartPoint[] =>
      sampled.map((p) => ({
        label: formatMetricTick(p.timestamp, range),
        value: Math.round(sel(p) * 1000) / 1000,
        periodStart: p.timestamp,
      }));
    return {
      cpu: toChart((p) => p.cpuPct),
      ram: toChart((p) => p.ramMb),
      disk: toChart((p) => p.diskGb),
      net: toChart((p) => p.networkMb),
    };
  }, [sampled, range]);

  const cpuVals = series.cpu.map((p) => p.value);
  const ramVals = series.ram.map((p) => p.value);
  const diskVals = series.disk.map((p) => p.value);
  const netVals = series.net.map((p) => p.value);

  const pending = loading || metricsLoading;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-sm font-medium text-text">Instance metrics</h2>
          <p className="mt-1 text-sm text-text-muted">
            {selected ? (
              <>
                Live resource usage for{" "}
                <span className="font-mono text-text-secondary">{selected.hostname}</span>
                {selected.plan ? ` · ${selected.plan}` : ""}
                {selected.cpu > 0 ? ` (${selected.cpu}c / ${Math.round(selected.ramMb / 1024)}GB)` : ""}. Updates
                automatically every 15 seconds.
              </>
            ) : (
              "Live per-instance resource usage. Updates automatically every 15 seconds."
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selected ? (
            <Link
              href={`/dashboard/instances/${selected.id}`}
              className="text-sm text-text-secondary transition-colors hover:text-text"
            >
              Open instance →
            </Link>
          ) : null}
          {instances.length > 0 ? (
            <div className="flex h-[30px] items-center rounded-sm border border-border-secondary bg-control px-3">
              <select
                value={instanceId}
                onChange={(e) => setInstanceId(e.target.value)}
                aria-label="Instance"
                className="appearance-none bg-transparent pr-4 text-[12px] text-text focus:outline-none cursor-pointer"
              >
                {instances.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.hostname}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <SegmentedControl size="sm" value={range} onChange={setRange} options={RANGES} />
        </div>
      </div>

      {pending ? (
        <p className="py-10 text-center text-sm text-text-muted">Loading metrics…</p>
      ) : instances.length === 0 ? (
        <DashCard className="py-10 text-center">
          <p className="text-sm font-medium text-text">No instances deployed</p>
          <p className="mt-2 text-sm text-text-muted">Deploy an instance to see its live resource usage here.</p>
        </DashCard>
      ) : points.length === 0 ? (
        <DashCard className="py-10 text-center">
          <p className="text-sm font-medium text-text">No metrics yet</p>
          <p className="mt-2 text-sm text-text-muted">
            Samples appear once our server starts reporting usage for this range.
          </p>
        </DashCard>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <MetricChartCard
            label="CPU utilization"
            peakLabel={`${Math.round(peak(cpuVals))}%`}
            color="var(--accent)"
            data={series.cpu}
            valueFormatter={(v) => `${v}%`}
            yMax={100}
          />
          <MetricChartCard
            label="Memory usage"
            peakLabel={`${formatPeak(peak(ramVals), "MB")}`}
            color="var(--info)"
            data={series.ram}
            valueFormatter={(v) => formatPeak(v, "MB")}
          />
          <MetricChartCard
            label="Disk usage"
            peakLabel={`${formatPeak(peak(diskVals), "GB")}`}
            color="var(--warning)"
            data={series.disk}
            valueFormatter={(v) => formatPeak(v, "GB")}
          />
          <MetricChartCard
            label="Network traffic"
            peakLabel={`${formatPeak(peak(netVals), "MB")}`}
            color="var(--text)"
            data={series.net}
            valueFormatter={(v) => formatPeak(v, "MB")}
          />
        </div>
      )}

      <p className="font-mono text-[10px] text-text-muted">Resource usage · range {range}</p>
    </div>
  );
}
