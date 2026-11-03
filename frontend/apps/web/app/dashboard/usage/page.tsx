"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { PriceTag, StatusDot } from "@nairacloud/ui";
import { api } from "@/lib/api";
import {
  ChartCard,
  DashCard,
  PageHeader,
  SegmentedControl,
  ServiceHealthPanel,
  SmoothAreaChart,
  SmoothBarChart,
  TimeRangePicker,
  type ChartPoint,
  type FleetHealth,
  type MetricInstanceOption,
  type TimeRange,
} from "@/components/dashboard";
import { ErrorState } from "@/components/error-state";

const InstanceMetricsPanel = dynamic(
  () => import("@/components/dashboard/instance-metrics").then((m) => m.InstanceMetricsPanel),
  {
    ssr: false,
    loading: () => <p className="py-10 text-center text-sm text-text-muted">Loading metrics…</p>,
  },
);

type Plan = {
  id: string;
  slug: string;
  name: string;
  description: string;
  cpu: number;
  ramMb: number;
  storageGb: number;
  priceNgn: number;
  status: string;
};

type UsageRollup = {
  id: string;
  instanceId: string;
  period: string;
  periodStart: string;
  avgCpuPct: number;
  avgRamMb: number;
  avgDiskGb: number;
  avgNetworkMb: number;
  samples: number;
};

type UsageSummary = {
  instanceCount: number;
  last24h: {
    instanceId: string;
    _avg: {
      cpuPct: number | null;
      ramMb: number | null;
      diskGb: number | null;
      networkMb: number | null;
    };
  }[];
  instances: { id: string; hostname: string; plan: string; status: string }[];
};

type ChartTab = "cpu" | "ram" | "disk" | "network";

type BillingEstimateLine = {
  code: string;
  label: string;
  quantity: number;
  unit: string;
  unitPriceNgn: number;
  amountNgn: number;
};

type BillingEstimateItem = {
  subscriptionId: string;
  instanceId: string;
  hostname: string;
  status: string;
  nextBillingDate: string;
  usage: {
    activeUsers: number;
    trafficGb: number;
    activeUsersUpdatedAt: string | null;
    peak?: { cpu: number; ramGb: number; storageGb: number; samples: number };
    billable?: { cpu: number; ramGb: number; storageGb: number };
    planIncluded?: { cpu: number; ramGb: number; storageGb: number };
  };
  quote: {
    lines: BillingEstimateLine[];
    totalNgn: number;
    overage: {
      activeUsers: number;
      trafficGb: number;
      cpu: number;
      ramGb: number;
      storageGb: number;
    };
    warnings: string[];
  };
};

type BillingEstimate = {
  items: BillingEstimateItem[];
  totalNgn: number;
};

type UsageSeries = {
  range: TimeRange;
  granularity: "minute" | "hour" | "day";
  averages: {
    cpuPct: number;
    ramMb: number;
    diskGb: number;
    networkMb: number;
  };
  points: {
    label: string;
    periodStart: string;
    instanceId: string;
    cpuPct: number;
    ramMb: number;
    diskGb: number;
    networkMb: number;
    samples: number;
  }[];
};

function rangeLabel(range: TimeRange): string {
  return range === "realtime" ? "Live" : range;
}

function planNameOf(plan: unknown): string {
  if (typeof plan === "string") return plan;
  if (plan && typeof plan === "object" && "name" in plan && typeof (plan as { name: unknown }).name === "string") {
    return (plan as { name: string }).name;
  }
  return "";
}

function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(key: string): string {
  const parts = key.split("-");
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  return new Date(y, m - 1, 1).toLocaleString("en-NG", { month: "short" });
}

function avg(nums: number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function isRunning(status: string): boolean {
  const s = status.toUpperCase();
  return s === "RUNNING" || s === "ACTIVE";
}

/** Format series timestamps in the viewer's local timezone. */
function formatSeriesLabel(iso: string, granularity: "minute" | "hour" | "day"): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  if (granularity === "minute" || granularity === "hour") {
    return d.toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  }
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export default function UsagePage() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [summary, setSummary] = useState<UsageSummary | null>(null);
  const [history, setHistory] = useState<UsageRollup[]>([]);
  const [series, setSeries] = useState<UsageSeries | null>(null);
  const [seriesLoading, setSeriesLoading] = useState(true);
  const [fleetHealth, setFleetHealth] = useState<FleetHealth | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<TimeRange>("24h");
  const [chartTab, setChartTab] = useState<ChartTab>("network");
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [estimate, setEstimate] = useState<BillingEstimate | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const searchParams = useSearchParams();
  const instanceFilter = searchParams.get("instance") || undefined;

  const load = useCallback(async () => {
    setLoading(true);
    setHealthLoading(true);
    setLoadError(null);
    try {
      const [pl, sum, hist, health, est] = await Promise.all([
        api().get("/v1/plans") as Promise<Plan[]>,
        api().get("/v1/usage/summary") as Promise<UsageSummary>,
        api().get("/v1/usage/history?months=2") as Promise<UsageRollup[]>,
        api().get("/v1/usage/health") as Promise<FleetHealth>,
        api().get("/v1/usage/billing-estimate") as Promise<BillingEstimate>,
      ]);
      setPlans(pl ?? []);
      setSummary(sum ?? null);
      setHistory(Array.isArray(hist) ? hist : []);
      setFleetHealth(health ?? null);
      setEstimate(est ?? null);
    } catch (err) {
      console.error("Failed to load usage", err);
      setLoadError(err);
    } finally {
      setLoading(false);
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Reload chart + ring averages when the range picker changes.
  // LIVE (realtime) also polls every 15s to match agent sample cadence.
  useEffect(() => {
    let cancelled = false;
    const loadSeries = async (quiet = false) => {
      if (!quiet) setSeriesLoading(true);
      try {
        const data = (await api().get(`/v1/usage/series?range=${range}`)) as UsageSeries;
        if (!cancelled) {
          setSeries(data ?? null);
          setLastUpdated(new Date().toLocaleTimeString());
        }
      } catch (err) {
        console.error("Failed to load usage series", err);
        if (!cancelled && !quiet) setSeries(null);
      } finally {
        if (!cancelled && !quiet) setSeriesLoading(false);
      }
    };
    void loadSeries(false);
    const pollMs = range === "realtime" ? 15_000 : 0;
    const id = pollMs > 0 ? window.setInterval(() => void loadSeries(true), pollMs) : 0;
    return () => {
      cancelled = true;
      if (id) window.clearInterval(id);
    };
  }, [range]);

  // Refresh service health every 30s so exited containers show up quickly.
  useEffect(() => {
    const tick = async () => {
      try {
        const health = (await api().get("/v1/usage/health")) as FleetHealth;
        setFleetHealth(health ?? null);
      } catch {
        /* keep last good sample */
      }
    };
    const id = window.setInterval(() => void tick(), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const matchPlan = (name: string) =>
    plans.find((p) => p.name === name || p.slug === name.toLowerCase() || p.name.toLowerCase() === name.toLowerCase());

  const allInstances = summary?.instances ?? [];
  const instances = instanceFilter
    ? allInstances.filter((i) => i.id === instanceFilter || i.hostname === instanceFilter)
    : allInstances;
  const liveCount = instances.filter((i) => isRunning(i.status)).length;

  const rangeAvgs = useMemo(() => {
    // Per-instance: compute from the instance's own series points or last24h row.
    if (instanceFilter) {
      if (series?.points?.length) {
        const pts = series.points.filter((p) => p.instanceId === instanceFilter && p.samples > 0);
        if (pts.length > 0) {
          return {
            cpu: avg(pts.map((p) => p.cpuPct)),
            ram: avg(pts.map((p) => p.ramMb)),
            disk: avg(pts.map((p) => p.diskGb)),
            network: avg(pts.map((p) => p.networkMb)),
          };
        }
      }
      const row = summary?.last24h?.find((r) => r.instanceId === instanceFilter);
      if (row) {
        return {
          cpu: row._avg?.cpuPct ?? 0,
          ram: row._avg?.ramMb ?? 0,
          disk: row._avg?.diskGb ?? 0,
          network: row._avg?.networkMb ?? 0,
        };
      }
      return { cpu: 0, ram: 0, disk: 0, network: 0 };
    }
    // Fleet-wide.
    if (series?.averages) {
      return {
        cpu: series.averages.cpuPct,
        ram: series.averages.ramMb,
        disk: series.averages.diskGb,
        network: series.averages.networkMb,
      };
    }
    const rows = summary?.last24h ?? [];
    return {
      cpu: avg(rows.map((r) => r._avg?.cpuPct ?? 0)),
      ram: avg(rows.map((r) => r._avg?.ramMb ?? 0)),
      disk: avg(rows.map((r) => r._avg?.diskGb ?? 0)),
      network: avg(rows.map((r) => r._avg?.networkMb ?? 0)),
    };
  }, [series, summary, instanceFilter]);

  // Per-instance averages for the SELECTED range — derived from the same
  // series so switching 24h/7d/30d updates every ring, chart and row at once.
  // Only periods with real samples count: the backend zero-fills the full
  // timeline (samples: 0) so ranges always have a full X axis, and folding
  // those placeholder points into the average would dilute real usage toward
  // zero whenever samples cover only part of the window.
  const perInstanceRange = useMemo(() => {
    const acc = new Map<string, { cpu: number; ram: number; disk: number; network: number; n: number }>();
    if (!series?.points?.length) return new Map<string, { cpu: number; ram: number; disk: number; network: number }>();
    for (const p of series.points) {
      if (p.samples <= 0) continue;
      const prev = acc.get(p.instanceId) ?? { cpu: 0, ram: 0, disk: 0, network: 0, n: 0 };
      acc.set(p.instanceId, {
        cpu: prev.cpu + p.cpuPct,
        ram: prev.ram + p.ramMb,
        disk: prev.disk + p.diskGb,
        network: prev.network + p.networkMb,
        n: prev.n + 1,
      });
    }
    const map = new Map<string, { cpu: number; ram: number; disk: number; network: number }>();
    for (const [id, a] of acc) {
      const n = a.n || 1;
      map.set(id, {
        cpu: a.cpu / n,
        ram: a.ram / n,
        disk: a.disk / n,
        network: a.network / n,
      });
    }
    return map;
  }, [series]);

  const totalStorageGb = useMemo(() => {
    return instances.reduce((sum, i) => {
      const planLabel = planNameOf(i.plan) || i.plan;
      return sum + (matchPlan(planLabel)?.storageGb ?? 0);
    }, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instances, plans]);

  const storagePct = totalStorageGb > 0 ? Math.min(100, (rangeAvgs.disk / totalStorageGb) * 100) : 0;

  const chartSeries: ChartPoint[] = useMemo(() => {
    const pts = series?.points ?? [];
    const filteredPts = instanceFilter
      ? pts.filter((p) => p.instanceId === instanceFilter && p.samples > 0)
      : pts.filter((p) => p.samples > 0);
    const granularity =
      series?.granularity ??
      (range === "realtime" ? "minute" : range === "24h" ? "hour" : "day");
    const sel =
      chartTab === "cpu"
        ? (p: (typeof filteredPts)[0]) => p.cpuPct
        : chartTab === "ram"
          ? (p: (typeof filteredPts)[0]) => p.ramMb
          : chartTab === "disk"
            ? (p: (typeof filteredPts)[0]) => p.diskGb
            : (p: (typeof filteredPts)[0]) => p.networkMb;
    // Aggregate per-instance series into a single timeline so the chart shows
    // the fleet average for the selected range (24h / 7d / 30d / LIVE).
    // Placeholder points (samples: 0) are skipped: they carry no measurement,
    // and averaging them in would drag every bar toward zero.
    const byTime = new Map<string, { sum: number; n: number; periodStart: string }>();
    for (const p of filteredPts) {
      if (p.samples <= 0) continue;
      const cur = byTime.get(p.periodStart) ?? { sum: 0, n: 0, periodStart: p.periodStart };
      cur.sum += sel(p);
      cur.n += 1;
      byTime.set(p.periodStart, cur);
    }
    return [...byTime.values()]
      .sort((a, b) => a.periodStart.localeCompare(b.periodStart))
      .map((b) => ({
        label: formatSeriesLabel(b.periodStart, granularity),
        value: Math.round((b.sum / Math.max(b.n, 1)) * 10) / 10,
        periodStart: b.periodStart,
      }));
  }, [series, chartTab, range, instanceFilter]);

  const chartMetric =
    chartSeries.length > 0
      ? Math.round(avg(chartSeries.map((p) => p.value)) * 10) / 10
      : Math.round(
          (chartTab === "cpu"
            ? rangeAvgs.cpu
            : chartTab === "ram"
              ? rangeAvgs.ram
              : chartTab === "disk"
                ? rangeAvgs.disk
                : rangeAvgs.network) * 10,
        ) / 10;

  const chartUnit = chartTab === "cpu" ? "%" : chartTab === "ram" ? " MB" : chartTab === "disk" ? " GB" : " MB";

  const instancePlanPrice = useMemo(() => {
    const map = new Map<string, number>();
    for (const i of instances) {
      const planLabel = planNameOf(i.plan) || i.plan;
      map.set(i.id, matchPlan(planLabel)?.priceNgn ?? 0);
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summary, plans]);

  const monthBars = useMemo(() => {
    // Spend chart is always last-6-months (billing cadence) — independent of
    // the usage range picker so the two panels stay distinct.
    const now = new Date();
    const keys: string[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      keys.push(monthKey(d));
    }

    const byMonth = new Map<string, Set<string>>();
    for (const key of keys) byMonth.set(key, new Set());

    for (const row of history) {
      if (instanceFilter && row.instanceId !== instanceFilter) continue;
      const key = monthKey(new Date(row.periodStart));
      if (!byMonth.has(key)) continue;
      byMonth.get(key)!.add(row.instanceId);
    }

    return keys.map((key) => {
      const ids = byMonth.get(key) ?? new Set();
      let spend = 0;
      for (const id of ids) spend += instancePlanPrice.get(id) ?? 0;
      if (spend === 0 && key === monthKey(now) && instances.length > 0) {
        spend = instances.reduce((s, i) => s + (instancePlanPrice.get(i.id) ?? 0), 0);
      }
      return { key, label: monthLabel(key), spend, hasData: ids.size > 0 || (key === monthKey(now) && spend > 0) };
    });
  }, [history, instancePlanPrice, instances, instanceFilter]);

  const rangeLabelShort = rangeLabel(range);

  const avgById = useMemo(() => {
    const map = new Map<string, { cpu: number; ram: number; disk: number; network: number }>();
    for (const row of summary?.last24h ?? []) {
      map.set(row.instanceId, {
        cpu: row._avg?.cpuPct ?? 0,
        ram: row._avg?.ramMb ?? 0,
        disk: row._avg?.diskGb ?? 0,
        network: row._avg?.networkMb ?? 0,
      });
    }
    return map;
  }, [summary]);

  const rows = instances.map((i) => {
    const planLabel = planNameOf(i.plan) || i.plan;
    const p = matchPlan(planLabel);
    const u = perInstanceRange.get(i.id) ?? avgById.get(i.id) ?? { cpu: 0, ram: 0, disk: 0, network: 0 };
    return {
      id: i.id,
      hostname: i.hostname,
      plan: planLabel,
      cpu: p?.cpu ?? 0,
      ramMb: p?.ramMb ?? 0,
      storageGb: p?.storageGb ?? 0,
      cost: p?.priceNgn ?? 0,
      status: i.status,
      cpuNow: Math.round(u.cpu),
      ramNow: Math.round(u.ram),
      diskNow: Math.round(u.disk * 100) / 100,
      networkNow: Math.round(u.network * 100) / 100,
    };
  });

  const filteredRows = instanceFilter ? rows.filter((r) => r.id === instanceFilter || r.hostname === instanceFilter) : rows;

  // Instance list for the per-instance live metrics panel (moved here from the
  // instance page's Metrics tab).
  const metricInstances = useMemo<MetricInstanceOption[]>(
    () =>
      instances.map((i) => {
        const planLabel = planNameOf(i.plan) || i.plan;
        const p = matchPlan(planLabel);
        return {
          id: i.id,
          hostname: i.hostname,
          plan: planLabel,
          cpu: p?.cpu ?? 0,
          ramMb: p?.ramMb ?? 0,
        };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [instances, plans],
  );

  const totalMonthly = rows.reduce((s, r) => s + r.cost, 0);
  const hasHistorySpend = monthBars.some((b) => b.spend > 0);

  const filteredInstance = instances.length === 1 ? instances[0] : undefined;
  const filteredPlan = filteredInstance ? matchPlan(planNameOf(filteredInstance.plan) || filteredInstance.plan) : undefined;

  if (loadError) {
    return (
      <section className="space-y-8">
        <PageHeader
          title={filteredInstance ? filteredInstance.hostname : "Usage"}
          description="CPU, memory, storage, and network across your fleet."
        />
        <ErrorState
          title="Couldn’t load your usage"
          error={loadError}
          fallback="We couldn’t load usage data for your fleet. Try again in a moment."
          onRetry={() => void load()}
        />
      </section>
    );
  }

  return (
    <section className="space-y-8">
      <PageHeader
        title={filteredInstance ? filteredInstance.hostname : "Usage"}
        description={
          filteredInstance
            ? `${filteredPlan?.name ?? planNameOf(filteredInstance.plan)} · ${filteredPlan?.cpu ?? 0} vCPU · ${(filteredPlan?.ramMb ?? 0) / 1024} GB RAM. Updates automatically every 15 seconds.`
            : "CPU, memory, storage, and network across your fleet."
        }
        actions={
          <div className="flex items-center gap-2">
            {filteredInstance ? (
              <Link
                href={`/dashboard/instances/${filteredInstance.id}`}
                className="text-xs text-accent hover:text-accent/90 underline underline-offset-4"
              >
                Open instance →
              </Link>
            ) : null}
            <TimeRangePicker value={range} onChange={setRange} />
          </div>
        }
        meta={
          seriesLoading ? (
            <span className="text-xs text-text-muted">Updating usage…</span>
          ) : lastUpdated ? (
            <span className="text-xs text-text-muted">Updated {lastUpdated}</span>
          ) : undefined
        }
      />

      <section
        aria-label="Usage summary"
        className="grid grid-cols-1 divide-y divide-border-subtle overflow-hidden rounded-lg border border-border-subtle bg-card sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4"
      >
        <div className="p-5">
          <p className="text-xs font-medium text-text-muted">Instances</p>
          <p className="mt-2 font-mono text-[22px] font-medium leading-none text-text tabular-nums">
            {liveCount}
            <span className="text-sm font-normal text-text-muted"> / {instances.length || 0}</span>
          </p>
          <p className="mt-2 text-xs text-text-muted">Running · {rangeLabelShort}</p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-text-muted">CPU</p>
          <p className="mt-2 font-mono text-[22px] font-medium leading-none text-text tabular-nums">
            {Math.round(rangeAvgs.cpu)}%
          </p>
          <p className="mt-2 text-xs text-text-muted">{rangeLabelShort} average</p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-text-muted">Storage</p>
          <p className="mt-2 font-mono text-[22px] font-medium leading-none text-text tabular-nums">
            {totalStorageGb > 0 ? `${rangeAvgs.disk < 10 ? rangeAvgs.disk.toFixed(1) : Math.round(rangeAvgs.disk)} GB` : "—"}
          </p>
          <p className="mt-2 text-xs text-text-muted">
            {totalStorageGb > 0 ? `of ${totalStorageGb} GB allocated · ${Math.round(storagePct)}%` : "No capacity data"}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-text-muted">Network</p>
          <p className="mt-2 font-mono text-[22px] font-medium leading-none text-text tabular-nums">
            {Math.round(rangeAvgs.network)} MB
          </p>
          <p className="mt-2 text-xs text-text-muted">{rangeLabelShort} average</p>
        </div>
      </section>

      {/* Charts + live */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard
          title={
            chartTab === "cpu"
              ? "CPU"
              : chartTab === "ram"
                ? "Memory"
                : chartTab === "disk"
                  ? "Storage"
                  : "Network traffic"
          }
          metric={
            <>
              {chartMetric}
              <span className="ml-1 text-sm font-normal text-text-muted">{chartUnit.trim()}</span>
              <span className="ml-2 text-xs text-text-muted">· {rangeLabelShort}</span>
            </>
          }
          controls={
            <SegmentedControl
              size="sm"
              accentActive
              value={chartTab}
              onChange={setChartTab}
              options={[
                { value: "cpu", label: "CPU" },
                { value: "ram", label: "RAM" },
                { value: "disk", label: "Disk" },
                { value: "network", label: "Network" },
              ]}
            />
          }
        >
          <SmoothAreaChart
            key={`${range}-${chartTab}`}
            data={chartSeries}
            emptyFrame
            color={
              chartTab === "cpu" || chartTab === "network"
                ? "var(--accent)"
                : chartTab === "ram"
                  ? "var(--info)"
                  : "var(--warning)"
            }
            yMax={chartTab === "cpu" ? 100 : undefined}
            valueFormatter={(v) => `${v}${chartUnit}`}
            axisFormatter={(v) =>
              chartTab === "cpu"
                ? `${Math.round(v)}%`
                : chartTab === "disk"
                  ? `${Math.round(v)}G`
                  : v >= 1024
                    ? `${(v / 1024).toFixed(1)}G`
                    : `${Math.round(v)}M`
            }
          />
        </ChartCard>

        <ChartCard
          title="Service health"
          metric={
            fleetHealth
              ? `${fleetHealth.summary.runningServices}/${fleetHealth.summary.totalServices}`
              : liveCount
          }
        >
          <ServiceHealthPanel health={fleetHealth} loading={healthLoading} />
        </ChartCard>
      </div>

      {/* Instance metrics (moved from the instance page's Metrics tab) */}
      <InstanceMetricsPanel instances={metricInstances} loading={loading} />

      {!filteredInstance && estimate && estimate.items.length > 0 ? (
        <DashCard className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-sm font-medium text-text">Upcoming renewal estimate</h2>
              <p className="mt-1 text-xs text-text-muted">
                Base plan (e.g. 1 vCPU / 1 GB) plus resource rank-up from peak or allocated CPU/RAM/disk, traffic, and reported active users.
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-xs text-text-muted">Estimated total</p>
              <p className="font-mono text-lg text-text">
                <PriceTag amount={estimate.totalNgn} />
              </p>
            </div>
          </div>
          <div className="space-y-3">
            {estimate.items
              .filter((item) => !instanceFilter || item.instanceId === instanceFilter || item.hostname === instanceFilter)
              .map((item) => (
                <div key={item.subscriptionId} className="min-w-0 rounded-md border border-border-faint bg-surface/40 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      href={`/dashboard/instances/${item.instanceId}`}
                      className="min-w-0 truncate font-mono text-sm text-accent hover:underline"
                      title={item.hostname}
                    >
                      {item.hostname}
                    </Link>
                    <span className="shrink-0 font-mono text-sm text-text">
                      <PriceTag amount={item.quote.totalNgn} />
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-text-muted">
                    Due {new Date(item.nextBillingDate).toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" })}
                    {item.usage.billable
                      ? ` · billable ${item.usage.billable.cpu} vCPU / ${item.usage.billable.ramGb} GB RAM / ${item.usage.billable.storageGb} GB disk`
                      : ""}
                    {" · "}
                    {item.usage.trafficGb.toLocaleString("en-NG")} GB traffic
                    {" · "}
                    {item.usage.activeUsers.toLocaleString("en-NG")} active users
                    {item.quote.overage.cpu > 0 ||
                    item.quote.overage.ramGb > 0 ||
                    item.quote.overage.storageGb > 0
                      ? ` · rank-up +${item.quote.overage.cpu} vCPU / +${item.quote.overage.ramGb} GB RAM / +${item.quote.overage.storageGb} GB disk`
                      : ""}
                  </p>
                  <ul className="mt-2 space-y-1">
                    {item.quote.lines.map((line) => (
                      <li key={`${item.subscriptionId}-${line.code}-${line.label}`} className="flex min-w-0 justify-between gap-3 text-xs text-text-muted">
                        <span className="min-w-0 truncate" title={line.label}>
                          {line.label}
                          {line.code !== "base" ? ` · ${line.quantity} ${line.unit}` : ""}
                        </span>
                        <span className="shrink-0 font-mono text-text">
                          <PriceTag amount={line.amountNgn} />
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
          </div>
        </DashCard>
      ) : null}

      {/* Spend + per-instance */}
      <div className="grid gap-4 lg:grid-cols-5">
        <DashCard className="lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-text-secondary">Spend · last 6 months</h2>
            <span className="text-xs text-text-muted">billing cadence</span>
          </div>
          <div className="mt-5">
            {loading ? (
              <p className="text-xs text-text-muted">Loading spend history…</p>
            ) : !hasHistorySpend ? (
              <p className="text-xs text-text-muted">No spend data yet.</p>
            ) : (
              <SmoothBarChart
                data={monthBars.map((b) => ({ label: b.label, value: b.spend }))}
                height={160}
                valueFormatter={(v) => `₦${v.toLocaleString("en-NG")}`}
                axisFormatter={(v) => (v >= 1000 ? `₦${Math.round(v / 1000)}k` : `₦${v}`)}
              />
            )}
          </div>
          <p className="mt-4 text-xs text-text-muted">
            Total monthly cost <PriceTag amount={totalMonthly} />
          </p>
        </DashCard>

        <DashCard padding={false} className="overflow-hidden lg:col-span-3">
          <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
            <div className="flex items-center gap-2">
              {instanceFilter ? (
                <>
                  <Link
                    href="/dashboard/usage"
                    className="text-xs text-accent hover:text-accent/90 underline underline-offset-4"
                  >
                    ← View all instances
                  </Link>
                  <span className="text-xs text-text-muted">·</span>
                  <span className="text-xs text-text-muted">{rangeLabelShort} averages</span>
                </>
              ) : (
                <>
                  {range === "realtime" && (
                    <span className="flex items-center gap-1.5 text-xs text-accent">
                      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-accent" />
                      Live
                    </span>
                  )}
                  <span className="text-xs text-text-muted">{rangeLabelShort} averages</span>
                </>
              )}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-border-faint text-xs font-medium text-text-muted">
                  <th className="px-4 py-2.5">Instance</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">CPU</th>
                  <th className="px-4 py-2.5 text-right">Memory</th>
                  <th className="px-4 py-2.5 text-right">Disk</th>
                  <th className="px-4 py-2.5 text-right">Network</th>
                  <th className="px-4 py-2.5 text-right">Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-faint">
                {filteredRows.map((r) => (
                  <tr key={r.id} className="transition-colors hover:bg-surface-hover/50">
                    <td className="max-w-[16rem] px-4 py-3">
                      <Link href={`/dashboard/instances/${r.id}`} className="block truncate font-mono text-sm text-text hover:text-accent" title={r.hostname}>
                        {r.hostname}
                      </Link>
                      <span className="mt-0.5 block truncate font-mono text-[11px] text-text-muted">{r.plan}</span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusDot status={r.status as "Running" | "Stopped" | "Error" | "Suspended" | "Creating" | "Paused"} />
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-text-muted tabular-nums">{r.cpuNow}%</td>
                    <td className="px-4 py-3 text-right font-mono text-text-muted tabular-nums">
                      {r.ramNow} / {r.ramMb} MB
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-text-muted tabular-nums">
                      {r.diskNow < 10 ? r.diskNow.toFixed(1) : Math.round(r.diskNow)}
                      {r.storageGb > 0 ? ` / ${r.storageGb}` : ""} GB
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-text-muted tabular-nums">{r.networkNow} MB</td>
                    <td className="px-4 py-3 text-right font-mono text-text tabular-nums">
                      <PriceTag amount={r.cost} />
                    </td>
                  </tr>
                ))}
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-sm text-text-muted">
                      {instanceFilter ? "No matching instance." : loading ? "Loading…" : "No instances deployed."}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </DashCard>
      </div>
    </section>
  );
}
