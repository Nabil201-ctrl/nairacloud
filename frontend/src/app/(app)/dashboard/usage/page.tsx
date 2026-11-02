"use client"

import { useMemo } from "react"

import { Page, PageHeader } from "@/components/app-shell/page"
import {
  AreaTimeSeries,
  BarTimeSeries,
  ChartCard,
  Heatmap,
  Stat,
  StatGroup,
  TickGauge,
} from "@/components/charts"
import {
  useUsageHistory,
  useUsageHealth,
  useUsageSeries,
  useUsageSummary,
  type UsageHistory,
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

const DAY_MS = 86_400_000
const monthShort = new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" })

type UsageHeatmap = {
  rows: string[]
  columns: string[]
  values: number[][]
  columnTicks: Record<number, string>
}

/** Average CPU per instance per week, for the calendar-style heatmap. */
function buildCpuHeatmap(
  history: UsageHistory,
  hostnames: Map<string, string>,
): UsageHeatmap | null {
  if (!history.length) return null

  const weekStart = (iso: string) => {
    const date = new Date(`${iso.slice(0, 10)}T00:00:00Z`)
    if (Number.isNaN(date.getTime())) return null
    const offset = (date.getUTCDay() + 6) % 7
    return date.getTime() - offset * DAY_MS
  }

  const weeks = new Set<number>()
  const instanceIds = new Set<string>()
  const buckets = new Map<string, { sum: number; count: number }>()

  for (const row of history) {
    const week = weekStart(row.periodStart)
    if (week === null) continue
    weeks.add(week)
    instanceIds.add(row.instanceId)
    const key = `${row.instanceId}|${week}`
    const bucket = buckets.get(key) ?? { sum: 0, count: 0 }
    bucket.sum += row.avgCpuPct ?? 0
    bucket.count += 1
    buckets.set(key, bucket)
  }

  const sortedWeeks = [...weeks].sort((a, b) => a - b)
  const sortedInstances = [...instanceIds]
  if (!sortedWeeks.length || !sortedInstances.length) return null

  const columns = sortedWeeks.map((week) => {
    const date = new Date(week)
    return `week of ${monthShort.format(date)} ${date.getUTCDate()}`
  })

  const columnTicks: Record<number, string> = {}
  let lastMonth = -1
  sortedWeeks.forEach((week, index) => {
    const date = new Date(week)
    const month = date.getUTCMonth()
    if (month !== lastMonth) {
      columnTicks[index] = monthShort.format(date)
      lastMonth = month
    }
  })

  const values = sortedInstances.map((instanceId) =>
    sortedWeeks.map((week) => {
      const bucket = buckets.get(`${instanceId}|${week}`)
      return bucket && bucket.count ? bucket.sum / bucket.count : 0
    }),
  )

  return {
    rows: sortedInstances.map((instanceId) => hostnames.get(instanceId) ?? instanceId.slice(-8)),
    columns,
    values,
    columnTicks,
  }
}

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

  const heatmap = useMemo(() => {
    const hostnames = new Map(
      (summary?.instances ?? []).flatMap((i) =>
        i.instanceId ? [[i.instanceId, i.hostname] as const] : [],
      ),
    )
    return buildCpuHeatmap(history ?? [], hostnames)
  }, [history, summary?.instances])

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
        <ChartCard title="CPU usage heatmap (last 6 months)">
          {heatmap ? (
            <Heatmap
              rows={heatmap.rows}
              columns={heatmap.columns}
              values={heatmap.values}
              columnTicks={heatmap.columnTicks}
              format={(value) => `${value.toFixed(1)}% CPU`}
            />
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
