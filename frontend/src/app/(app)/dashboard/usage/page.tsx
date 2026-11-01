"use client"

import { useMemo } from "react"

import { Page, PageHeader } from "@/components/app-shell/page"
import {
  AreaTimeSeries,
  BarTimeSeries,
  ChartCard,
  Delta,
  Heatmap,
  Stat,
  StatGroup,
  TickGauge,
  UsageMeter,
} from "@/components/charts"
import { usageSummaryQuery, useUsageHistory, useUsageHealth, useUsageSeries } from "@/features/usage/usage"

const cpuSeries = [
  { key: "cpu", label: "CPU %", color: "brand" as const },
]
const ramSeries = [
  { key: "ram", label: "RAM %", color: "accent" as const },
]
const diskSeries = [
  { key: "disk", label: "Disk %", color: "success" as const },
]
const networkSeries = [
  { key: "network", label: "Network MB", color: "warning" as const },
]

export default function UsagePage() {
  const { data: summary, isPending: summaryPending, error: summaryError } = useUsageSummary()
  const { data: history, isPending: historyPending } = useUsageHistory(6)
  const { data: series } = useUsageSeries()
  const { data: health } = useUsageHealth()

  const cpuData = useMemo(
    () =>
      series?.cpu.map((p) => ({ date: p.timestamp, cpu: p.value })) ?? [],
    [series],
  )
  const ramData = useMemo(
    () =>
      series?.ram.map((p) => ({ date: p.timestamp, ram: p.value })) ?? [],
    [series],
  )
  const diskData = useMemo(
    () =>
      series?.disk.map((p) => ({ date: p.timestamp, disk: p.value })) ?? [],
    [series],
  )
  const networkData = useMemo(
    () =>
      series?.network.map((p) => ({ date: p.timestamp, network: p.value })) ?? [],
    [series],
  )

  const instanceCount = summary?.instanceCount ?? 0
  const running = summary?.instances.filter((i) => i.status.toUpperCase() === "RUNNING").length ?? 0
  const latestCpu = series?.cpu[series.cpu.length - 1]?.value ?? 0
  const latestRam = series?.ram[series.ram.length - 1]?.value ?? 0

  return (
    <Page width="wide">
      <PageHeader title="Usage" description="Instance usage summary, health metrics, and billing run rate." />

      {/* Top stats */}
      <StatGroup>
        <Stat title="Instances" value={instanceCount} delta={running} deltaSuffix="running" />
        <Stat title="CPU" value={latestCpu.toFixed(0)} deltaSuffix="%" />
        <Stat title="RAM" value={latestRam.toFixed(0)} deltaSuffix="%" />
        <Stat title="Samples (24h)" value={summary?.last24h.length ?? 0} />
      </StatGroup>

      {/* Health */}
      {health && (
        <div className="grid gap-4">
          <div className="rounded-lg border border-border-subtle bg-card p-5">
            <h3 className="text-sm font-semibold text-text mb-3">Platform health</h3>
            <div className="flex items-center gap-3">
              <TickGauge value={health.instances} label="Instances" />
              <TickGauge value={health.nodes} label="Nodes" />
            </div>
            <p className="mt-2 text-xs text-text-muted">{health.status}</p>
          </div>
        </div>
      )}

      {/* Time series graphs */}
      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <ChartCard title="CPU usage" subtitle="Last 6 hours">
          <AreaTimeSeries data={cpuData} series={cpuSeries} height={240} />
        </ChartCard>
        <ChartCard title="RAM usage" subtitle="Last 6 hours">
          <AreaTimeSeries data={ramData} series={ramSeries} height={240} />
        </ChartCard>
        <ChartCard title="Disk usage" subtitle="Last 6 hours">
          <BarTimeSeries data={diskData} series={diskSeries} height={240} />
        </ChartCard>
        <ChartCard title="Network" subtitle="Last 6 hours">
          <BarTimeSeries data={networkData} series={networkSeries} height={240} />
        </ChartCard>
      </div>

      {/* Heatmap */}
      <div className="mt-8 grid gap-4">
        <ChartCard title="Usage heatmap (last 6 months)" subtitle="Per-instance rollups">
          <Heatmap
            data={(history ?? []).map((h) => ({
              date: h.periodStart,
              cpu: h.avgCpuPct,
              ram: h.avgRamMb,
            }))}
            series={[{ key: "cpu", label: "CPU %" }, { key: "ram", label: "RAM MB" }]}
            height={260}
          />
        </ChartCard>
      </div>

      {/* Usage meters */}
      <div className="mt-8 grid gap-4 lg:grid-cols-3">
        <UsageMeter title="CPU" value={latestCpu} min={0} max={100} suffix="%" />
        <UsageMeter title="RAM" value={latestRam} min={0} max={100} suffix="%" />
        <UsageMeter title="Instances" value={instanceCount} min={0} max={Math.max(instanceCount, 10)} suffix="" />
      </div>

      {summaryPending && <p className="text-text-muted">Loading usage data…</p>}
      {summaryError && <p className="text-destructive">Failed to load usage data.</p>}
    </Page>
  )
}
