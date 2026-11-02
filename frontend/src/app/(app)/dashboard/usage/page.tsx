"use client"

import { useMemo } from "react"

import { Page, PageHeader } from "@/components/app-shell/page"
import {
  AreaTimeSeries,
  BarTimeSeries,
  ChartCard,
  Stat,
  StatGroup,
  TickGauge,
} from "@/components/charts"
import { chartColor } from "@/components/charts/types"
import {
  useUsageHistory,
  useUsageHealth,
  useUsageSeries,
  useUsageSummary,
} from "@/features/usage/usage"

const cpuSeries = [
  { key: "value", label: "CPU %", color: "chart-1" as const },
]
const ramSeries = [
  { key: "value", label: "RAM MB", color: "chart-2" as const },
]
const diskSeries = [
  { key: "value", label: "Disk GB", color: "chart-3" as const },
]
const networkSeries = [
  { key: "value", label: "Network MB", color: "chart-4" as const },
]

export default function UsagePage() {
  const { data: summary, isPending: summaryPending, error: summaryError } = useUsageSummary()
  const { data: history } = useUsageHistory(6)
  const { data: series } = useUsageSeries()
  const { data: health } = useUsageHealth()

  const points = series?.points ?? []

  const byMetric = (key: "cpuPct" | "ramMb" | "diskGb" | "networkMb") => {
    const byTime = new Map<string, { sum: number; count: number }>()
    for (const p of points) {
      const cur = byTime.get(p.periodStart) ?? { sum: 0, count: 0 }
      cur.sum += p[key]
      cur.count += 1
      byTime.set(p.periodStart, cur)
    }
    return [...byTime.entries()].map(([periodStart, { sum, count }]) => ({
      date: periodStart,
      value: count ? sum / count : 0,
    }))
  }

  const cpuData = useMemo(() => byMetric("cpuPct"), [points])
  const ramData = useMemo(() => byMetric("ramMb"), [points])
  const diskData = useMemo(() => byMetric("diskGb"), [points])
  const networkData = useMemo(() => byMetric("networkMb"), [points])

  const instanceCount = summary?.instanceCount ?? 0
  const running = (summary?.instances ?? []).filter((i: { status: string }) => i.status.toUpperCase() === "RUNNING").length
  const latestCpu = cpuData[cpuData.length - 1]?.value ?? 0
  const latestRam = ramData[ramData.length - 1]?.value ?? 0

  return (
    <Page width="wide">
      <PageHeader title="Usage" description="Instance usage summary, health metrics, and billing run rate." />

      {/* Top stats */}
      <StatGroup>
        <Stat label="Instances" value={instanceCount} unit={running + " running"} />
        <Stat label="CPU" value={latestCpu.toFixed(0)} unit="%" />
        <Stat label="RAM" value={latestRam.toFixed(0)} unit="%" />
        <Stat label="Samples (24h)" value={summary?.last24h.length ?? 0} />
      </StatGroup>

      {/* Health */}
      {health && (
        <div className="grid gap-4">
          <div className="rounded-lg border border-border-subtle bg-card p-5">
            <h3 className="text-sm font-semibold text-text mb-3">Platform health</h3>
            <div className="flex items-center gap-3">
              <TickGauge value={health.summary.instances} label="Instances" />
              <TickGauge value={health.summary.healthy} label="Healthy" />
            </div>
            <p className="mt-2 text-xs text-text-muted">
              {health.summary.healthy} healthy · {health.summary.degraded} degraded · {health.summary.down} down
            </p>
          </div>
        </div>
      )}

      {/* Time series graphs */}
      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <ChartCard title="CPU usage">
          <AreaTimeSeries data={cpuData} series={cpuSeries} height={240} />
        </ChartCard>
        <ChartCard title="RAM usage">
          <AreaTimeSeries data={ramData} series={ramSeries} height={240} />
        </ChartCard>
        <ChartCard title="Disk usage">
          <BarTimeSeries data={diskData} series={diskSeries} height={240} />
        </ChartCard>
        <ChartCard title="Network">
          <BarTimeSeries data={networkData} series={networkSeries} height={240} />
        </ChartCard>
      </div>

      {/* Heatmap */}
      <div className="mt-8 grid gap-4">
        <ChartCard title="Usage heatmap (last 6 months)">
          {(history ?? []).length > 0 ? (
            <div className="flex flex-col gap-3">
              {(history ?? []).map((h) => (
                <div key={h.id} className="flex items-center gap-3 px-2 py-1 text-sm">
                  <span className="w-16 truncate text-text-muted">{h.period}</span>
                  <div className="flex-1 h-1 rounded-full bg-border/50 overflow-hidden">
                    <span
                      className="h-full rounded-full bg-brand"
                      style={{ width: `${Math.min(100, h.avgCpuPct)}%` }}
                    />
                  </div>
                  <span className="w-20 text-right font-mono text-xs text-text">
                    {h.avgCpuPct.toFixed(1)}% CPU
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-text-muted">No usage history available.</p>
          )}
        </ChartCard>
      </div>

      {/* Usage meters */}
      <div className="mt-8 grid gap-4 lg:grid-cols-3">
        <div className="rounded-lg border border-border-subtle bg-card p-5">
          <p className="text-xs font-medium text-text-muted">CPU</p>
          <div className="mt-2 h-4 w-full rounded-full bg-border/50 overflow-hidden">
            <span className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, latestCpu)}%` }} />
          </div>
          <p className="mt-1 text-xs text-text">{latestCpu.toFixed(1)}%</p>
        </div>
        <div className="rounded-lg border border-border-subtle bg-card p-5">
          <p className="text-xs font-medium text-text-muted">RAM</p>
          <div className="mt-2 h-4 w-full rounded-full bg-border/50 overflow-hidden">
            <span className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, latestRam)}%` }} />
          </div>
          <p className="mt-1 text-xs text-text">{latestRam.toFixed(1)}%</p>
        </div>
        <div className="rounded-lg border border-border-subtle bg-card p-5">
          <p className="text-xs font-medium text-text-muted">Instances</p>
          <div className="mt-2 h-4 w-full rounded-full bg-border/50 overflow-hidden">
            <span className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, instanceCount)}%` }} />
          </div>
          <p className="mt-1 text-xs text-text">{instanceCount}</p>
        </div>
      </div>

      {summaryPending && <p className="text-text-muted">Loading usage data…</p>}
      {summaryError && <p className="text-destructive">Failed to load usage data.</p>}
    </Page>
  )
}
