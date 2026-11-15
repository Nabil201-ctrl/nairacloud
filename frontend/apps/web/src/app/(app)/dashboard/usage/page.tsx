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
  useBillingEstimate,
  usePaygCostSeries,
  usePaygRates,
  useUsageHistory,
  useUsageHealth,
  useUsageSeries,
  useUsageSummary,
  type UsageHistory,
} from "@/features/usage/usage"
import { formatStorageGB, formatMemoryMB, formatNetworkMB } from "@/lib/format"

const cpuSeries = [
  { key: "value", label: "CPU %", color: "chart-1" as const },
]
const ramSeries = [
  { key: "value", label: "RAM MB", color: "chart-2" as const },
]
const diskSeries = [
  { key: "value", label: "Disk", color: "chart-3" as const },
]
const networkSeries = [
  { key: "value", label: "Network MB", color: "chart-4" as const },
]
const paygCostSeriesKeys = [
  { key: "baseNgn", label: "Plan base", color: "chart-2" as const },
  { key: "overageNgn", label: "Resource overage", color: "chart-1" as const },
]

const monthShort = new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" })

type UsageHeatmap = {
  rows: string[]
  columns: string[]
  values: number[][]
  columnTicks: Record<number, string>
}

const HEATMAP_COLUMNS = Array.from({ length: 31 }, (_, i) => String(i + 1))
const HEATMAP_COLUMN_TICKS: Record<number, string> = {
  0: "1",
  4: "5",
  9: "10",
  14: "15",
  19: "20",
  24: "25",
  29: "30",
}

/** Average CPU per calendar day over the last six months: one row per month. */
function buildCpuHeatmap(history: UsageHistory): UsageHeatmap | null {
  if (!history.length) return null

  const byDay = new Map<string, { sum: number; count: number }>()
  for (const row of history) {
    const day = row.periodStart.slice(0, 10)
    if (!day) continue
    const bucket = byDay.get(day) ?? { sum: 0, count: 0 }
    bucket.sum += row.avgCpuPct ?? 0
    bucket.count += 1
    byDay.set(day, bucket)
  }

  const months = [...new Set([...byDay.keys()].map((day) => day.slice(0, 7)))].sort()
  if (!months.length) return null

  const rows = months.map((month) => {
    const [year, monthIndex] = month.split("-").map(Number)
    return monthShort.format(new Date(Date.UTC(year, monthIndex - 1, 1)))
  })

  const values = months.map((month) => {
    const days = Array<number>(HEATMAP_COLUMNS.length).fill(0)
    for (const [day, bucket] of byDay) {
      if (!day.startsWith(month)) continue
      const date = Number(day.slice(8, 10))
      if (date >= 1 && date <= HEATMAP_COLUMNS.length) {
        days[date - 1] = bucket.count ? bucket.sum / bucket.count : 0
      }
    }
    return days
  })

  return {
    rows,
    columns: HEATMAP_COLUMNS,
    values,
    columnTicks: HEATMAP_COLUMN_TICKS,
  }
}

export default function UsagePage() {
  const { data: summary, isPending: summaryPending, error: summaryError } = useUsageSummary()
  const { data: history } = useUsageHistory(6)
  const { data: series } = useUsageSeries()
  const { data: health } = useUsageHealth()
  const { data: estimate } = useBillingEstimate()
  const { data: rates } = usePaygRates()
  const { data: paygCost } = usePaygCostSeries(30)

  const points = series?.points ?? []
  const paygEnabled =
    Boolean(paygCost?.enabled) ||
    (estimate?.items ?? []).some((item) => item.payAsYouGoEnabled)
  const paygCostData = useMemo(
    () =>
      (paygCost?.points ?? []).map((p) => ({
        date: p.date,
        baseNgn: p.baseNgn,
        overageNgn: p.overageNgn,
        totalNgn: p.totalNgn,
      })),
    [paygCost],
  )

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

  const heatmap = useMemo(() => buildCpuHeatmap(history ?? []), [history])

  const instanceCount = summary?.instanceCount ?? 0
  const running = (summary?.instances ?? []).filter((i: { status: string }) => i.status.toUpperCase() === "RUNNING").length

  // Fleet-wide averages from summary's per-instance 24h averages (/v1/usage/summary)
  const fleetCpuPct = useMemo(() => {
    const rows = summary?.last24h ?? []
    if (!rows.length) return null
    return rows.reduce((sum: number, r: { _avg?: { cpuPct?: number } }) => sum + (r._avg?.cpuPct ?? 0), 0) / rows.length
  }, [summary])

  const fleetRamMb = useMemo(() => {
    const rows = summary?.last24h ?? []
    if (!rows.length) return null
    return rows.reduce((sum: number, r: { _avg?: { ramMb?: number } }) => sum + (r._avg?.ramMb ?? 0), 0) / rows.length
  }, [summary])

  const latestCpu = fleetCpuPct ?? cpuData[cpuData.length - 1]?.value ?? 0
  const latestRamGb = ((fleetRamMb ?? ramData[ramData.length - 1]?.value ?? 0) / 1024)

  return (
    <Page width="wide">
      <PageHeader
        title="Usage"
        description="Instance usage summary, health metrics, and pay-for-what-you-use billing."
      />

      {/* Top stats */}
      <StatGroup>
        <Stat label="Instances" value={instanceCount} unit={running + " running"} />
        <Stat label="CPU" value={latestCpu.toFixed(0)} unit="%" />
        <Stat label="RAM" value={formatMemoryMB(fleetRamMb ?? ramData[ramData.length - 1]?.value ?? 0)} />
        <Stat label="Samples (24h)" value={summary?.last24h.length ?? 0} />
      </StatGroup>

      {(estimate || rates) && (
        <div className="mt-8 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <div className="rounded-lg border border-border-subtle bg-card p-5">
            <p className="text-xs font-medium text-text-muted">Upcoming renewal estimate</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight text-text">
              ₦{(estimate?.totalNgn ?? 0).toLocaleString("en-NG")}
            </p>
            <ul className="mt-4 space-y-3 border-t border-border/60 pt-4">
              {(estimate?.items ?? []).length === 0 ? (
                <li className="text-xs text-text-muted">No active subscriptions yet.</li>
              ) : (
                (estimate?.items ?? []).map((item) => (
                  <li key={item.subscriptionId} className="text-xs">
                    <div className="flex items-center justify-between gap-3">
                      <span className="truncate font-medium text-text">
                        {item.hostname || item.instanceId.slice(0, 10)}
                        {item.payAsYouGoEnabled ? (
                          <span className="ml-2 rounded-full bg-brand/15 px-2 py-0.5 text-[10px] text-brand">
                            PAYG
                          </span>
                        ) : null}
                      </span>
                      <span className="font-mono text-text">
                        ₦{item.quote.totalNgn.toLocaleString("en-NG")}
                      </span>
                    </div>
                    <ul className="mt-1 space-y-0.5 text-text-muted">
                      {item.quote.lines.map((line) => (
                        <li key={`${item.subscriptionId}-${line.code}`} className="flex justify-between gap-2">
                          <span className="truncate">{line.label}</span>
                          <span className="font-mono">₦{line.amountNgn.toLocaleString("en-NG")}</span>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))
              )}
            </ul>
          </div>
          <div className="rounded-lg border border-border-subtle bg-card p-5">
            <p className="text-xs font-medium text-text-muted">Pay-as-you-go rates (NGN)</p>
            <p className="mt-1 text-xs leading-relaxed text-text-muted">
              Pay for resources used (peak CPU, RAM, egress) when PAYG is on. User counts are not billed.
              Rates come from the control plane.
            </p>
            <dl className="mt-4 space-y-2 border-t border-border/60 pt-4 text-xs">
              <div className="flex justify-between gap-3">
                <dt className="text-text-muted">Extra vCPU / month</dt>
                <dd className="font-mono text-text">₦{(rates?.perExtraCpuNgn ?? estimate?.rates?.perExtraCpuNgn ?? 0).toLocaleString("en-NG")}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-text-muted">Extra GB RAM / month</dt>
                <dd className="font-mono text-text">₦{(rates?.perExtraRamGbNgn ?? estimate?.rates?.perExtraRamGbNgn ?? 0).toLocaleString("en-NG")}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-text-muted">Egress / GB over {(rates?.includedTrafficGb ?? estimate?.rates?.includedTrafficGb ?? 0)} GB</dt>
                <dd className="font-mono text-text">₦{(rates?.perTrafficGbNgn ?? estimate?.rates?.perTrafficGbNgn ?? 0).toLocaleString("en-NG")}</dd>
              </div>
            </dl>
          </div>
        </div>
      )}

      {/* Health — TickGauge expects 0–1; summary counts are absolute. */}
      {health && (() => {
        const total = Math.max(1, health.summary.instances)
        const healthyShare = health.summary.healthy / total
        const serviceTotal = health.summary.totalServices
        const serviceShare =
          serviceTotal > 0 ? health.summary.runningServices / serviceTotal : healthyShare
        const fleetColor =
          healthyShare >= 0.9 ? "chart-1" : healthyShare >= 0.5 ? "chart-3" : "chart-5"
        const serviceColor =
          serviceShare >= 0.9 ? "chart-1" : serviceShare >= 0.5 ? "chart-3" : "chart-5"
        return (
          <div className="mt-6 grid gap-4">
            <div className="rounded-lg border border-border bg-card p-5">
              <h3 className="mb-4 text-sm font-semibold text-foreground">Platform health</h3>
              <div className="grid gap-6 sm:grid-cols-2">
                <div className="flex flex-col items-center gap-2">
                  <TickGauge
                    value={healthyShare}
                    size={160}
                    color={fleetColor}
                    label="Fleet health"
                  >
                    <div className="flex max-w-[7rem] flex-col items-center gap-1 px-2">
                      <span className="text-sm font-semibold leading-none text-foreground">
                        {Math.round(healthyShare * 100)}%
                      </span>
                      <span className="text-[11px] leading-snug text-muted-foreground">
                        {health.summary.healthy}/{health.summary.instances} clusters healthy
                      </span>
                    </div>
                  </TickGauge>
                </div>
                <div className="flex flex-col items-center gap-2">
                  <TickGauge
                    value={serviceShare}
                    size={160}
                    color={serviceColor}
                    label="Services health"
                  >
                    <div className="flex max-w-[7rem] flex-col items-center gap-1 px-2">
                      <span className="text-sm font-semibold leading-none text-foreground">
                        {serviceTotal > 0
                          ? `${health.summary.runningServices}/${serviceTotal}`
                          : health.summary.healthy}
                      </span>
                      <span className="text-[11px] leading-snug text-muted-foreground">
                        {serviceTotal > 0
                          ? "nested services up"
                          : "clusters up (no nested services)"}
                      </span>
                    </div>
                  </TickGauge>
                </div>
              </div>
              <p className="mt-3 text-center text-xs text-muted-foreground">
                {health.summary.healthy} healthy · {health.summary.degraded} degraded ·{" "}
                {health.summary.down} down
              </p>
              {health.instances.length > 0 ? (
                <ul className="mt-4 grid gap-2 border-t border-border/60 pt-4 sm:grid-cols-2">
                  {health.instances.map((inst) => (
                    <li
                      key={inst.instanceId}
                      className="flex items-center justify-between gap-3 rounded-md border border-border/50 px-3 py-2 text-xs"
                    >
                      <span className="truncate font-mono text-muted-foreground">
                        {(inst as { hostname?: string }).hostname || inst.instanceId.slice(0, 10)}
                      </span>
                      <span className="capitalize text-foreground">{inst.status}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>
        )
      })()}

      {paygEnabled ? (
        <div className="mt-8">
          <ChartCard title="Estimated PAYG cost (NGN / day)">
            <p className="text-xs text-text-muted">
              Plan base prorated daily plus resource overages from peak CPU, RAM, and egress.
              User counts are not billed.
            </p>
            {paygCostData.length > 0 ? (
              <BarTimeSeries data={paygCostData} series={paygCostSeriesKeys} height={260} stacked />
            ) : (
              <p className="text-xs text-text-muted">
                No PAYG cost samples yet. Costs appear after metrics collect for enabled instances.
              </p>
            )}
          </ChartCard>
        </div>
      ) : null}

      {/* Time series graphs */}
      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <ChartCard title="CPU usage">
          <AreaTimeSeries data={cpuData} series={cpuSeries} height={240} />
        </ChartCard>
        <ChartCard title="RAM usage">
          <AreaTimeSeries data={ramData} series={ramSeries} height={240} format={formatMemoryMB} />
        </ChartCard>
        <ChartCard title="Disk usage">
          <BarTimeSeries data={diskData} series={diskSeries} height={240} format={formatStorageGB} />
        </ChartCard>
        <ChartCard title="Network">
          <BarTimeSeries data={networkData} series={networkSeries} height={240} format={formatNetworkMB} />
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
            <span className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, latestRamGb * 100)}%` }} />
          </div>
          <p className="mt-1 text-xs text-text">{formatMemoryMB(fleetRamMb ?? ramData[ramData.length - 1]?.value ?? 0)}</p>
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
