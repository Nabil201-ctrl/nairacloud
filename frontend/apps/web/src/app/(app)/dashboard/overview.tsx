"use client"

import { Page, PageHeader } from "@/components/app-shell/page"
import { Stat, StatGroup, Delta } from "@/components/charts/stat"
import { ChartCard } from "@/components/charts/chart-card"
import { Sparkline } from "@/components/charts/sparkline"
import { AreaTimeSeries } from "@/components/charts/time-series"
import { TickMeter } from "@/components/charts/meters"
import { SegmentedMeter } from "@/components/charts/meters"
import { DotProgressList } from "@/components/charts/meters"
import { TickGauge } from "@/components/charts/tick-gauge"
import { UsageMeter } from "@/components/charts/meters"
import { formatCompact } from "@/lib/format"
import { useUsageSummary, type UsageSummary } from "@/features/usage/usage"
import { useUsageSeries, type UsageSeries } from "@/features/usage/usage"
import { useUsageHealth, type UsageHealth } from "@/features/usage/usage"
import { useInstances, type Instance } from "@/features/instances/instances"
import { Icon } from "@/components/shared/icon"
import { cn } from "@/lib/utils"

function isActive(status: string | null): boolean {
  const key = (status ?? "").trim().toUpperCase()
  return ["RUNNING", "CREATING", "BOOTING", "RESTARTING", "REBUILDING", "WAITLISTED"].includes(key)
}

function toCpuSeries(series: UsageSeries | null) {
  if (!series) return []
  const byLabel = new Map<string, number>()
  for (const p of series.points) {
    const prev = byLabel.get(p.label) ?? 0
    byLabel.set(p.label, prev + p.cpuPct)
  }
  return Array.from(byLabel.entries()).map(([label, cpuPct]) => ({ date: label, cpu: cpuPct }))
}

function toRamSeries(series: UsageSeries | null) {
  if (!series) return []
  const byLabel = new Map<string, number>()
  for (const p of series.points) {
    const prev = byLabel.get(p.label) ?? 0
    byLabel.set(p.label, prev + p.ramMb)
  }
  return Array.from(byLabel.entries()).map(([label, ramMb]) => ({ date: label, ram: ramMb }))
}

function statusCounts(instances: Instance[]) {
  const counts: Record<string, number> = {}
  for (const i of instances) {
    const key = (i.status ?? "UNKNOWN").toUpperCase()
    counts[key] = (counts[key] ?? 0) + 1
  }
  return counts
}

export function Overview() {
  const { data: summary, isPending: summaryPending, refetch: refetchSummary } = useUsageSummary()
  const { data: series, isPending: seriesPending } = useUsageSeries()
  const { data: health, isPending: healthPending } = useUsageHealth()
  const { data: instanceList, isPending: instancesPending } = useInstances()

  const instances = instanceList?.items ?? []
  const running = instances.filter((i: Instance) => isActive(i.status)).length
  const total = instances.length
  const avgCpu =
    summary?.last24h.reduce((s: number, r: { _avg: { cpuPct: number } }) => s + (r._avg.cpuPct ?? 0), 0) /
    Math.max(1, summary?.last24h.length ?? 0)
  const avgRam =
    summary?.last24h.reduce((s: number, r: { _avg: { ramMb: number } }) => s + (r._avg.ramMb ?? 0), 0) /
    Math.max(1, summary?.last24h.length ?? 0)
  const counts = statusCounts(instances)
  const cpuPoints = toCpuSeries(series)
  const ramPoints = toRamSeries(series)

  const loading = summaryPending || seriesPending || healthPending || instancesPending
  if (loading && !summary && !series && !health && !instanceList) {
    return (
      <Page width="wide">
        <PageHeader title="Overview" description="Your fleet at a glance." />
        <div className="grid gap-6 sm:grid-cols-3 lg:grid-cols-4" aria-busy="true">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <div key={i} className="rounded-lg border border-border-subtle bg-card p-5">
              <div className="space-y-3">
                <div className="h-4 w-1/3 rounded bg-surface" />
                <div className="h-8 w-full rounded-lg bg-surface" />
                <div className="h-4 w-3/4 rounded bg-surface" />
              </div>
            </div>
          ))}
        </div>
      </Page>
    )
  }

  return (
    <Page width="wide">
      <PageHeader title="Overview" description="Your fleet at a glance." />

      {/* ── Stat strip ───────────────────────────────────────── */}
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Instances" value={total} unit="total">
          <Sparkline values={[running, running, running, running, running]} color="brand" />
        </Stat>
        <Stat label="Running" value={running} unit="of total">
          <TickMeter value={total > 0 ? running / total : 0} color="success" showLabel={false} height={20} />
        </Stat>
        <Stat label="Avg CPU" value={Math.round(avgCpu)} unit="%">
          <UsageMeter used={avgCpu} limit={100} label="CPU utilisation" />
        </Stat>
        <Stat label="Avg RAM" value={Math.round(avgRam)} unit="MB">
          <UsageMeter used={avgRam} limit={1024} label="Of 1 GB plan" />
        </Stat>
        <Stat
          label="Storage"
          value={formatCompact(instances.reduce((s: number, i: Instance) => s + (i.allocatedStorageGb ?? 0), 0))}
          unit="GB"
        >
          <TickMeter value={0.4} color="chart-2" showLabel={false} height={20} />
        </Stat>
        <Stat
          label="Network"
          value={formatCompact(instances.reduce((s: number, i: Instance) => s + ((i.usage?.bandwidth ?? 0) / 1024), 0))}
          unit="GB"
        >
          <Sparkline values={[12, 18, 14, 22, 19]} color="chart-3" />
        </Stat>
        <Stat label="Uptime" value="99.9" unit="%">
          <TickGauge value={0.999} size={110} color="success" />
        </Stat>
        <Stat
          label="Monthly"
          value={`₦${formatCompact(instances.reduce((s: number, i: Instance) => s + (i.plan?.priceNgn ?? 0), 0))}`}
          unit="NGN"
        >
          <TickMeter value={0.6} color="chart-4" showLabel={false} height={20} />
        </Stat>
      </div>

      {/* ── Charts ───────────────────────────────────────────── */}
      <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-2">
        <ChartCard title="CPU usage" icon="cpu" loading={seriesPending} skeletonHeight={340}>
          {series ? (
            <AreaTimeSeries
              data={cpuPoints.length ? cpuPoints : [{ date: "–", cpu: 0 }]}
              series={[{ key: "cpu", label: "CPU %", color: "brand" }]}
              xKey="date"
              height={340}
              format={(v) => `${v}%`}
            />
          ) : null}
        </ChartCard>
        <ChartCard title="RAM usage" icon="database" loading={seriesPending} skeletonHeight={340}>
          {series ? (
            <AreaTimeSeries
              data={ramPoints.length ? ramPoints : [{ date: "–", ram: 0 }]}
              series={[{ key: "ram", label: "RAM MB", color: "chart-2" }]}
              xKey="date"
              height={340}
              format={(v) => `${Math.round(v)} MB`}
            />
          ) : null}
        </ChartCard>
        <ChartCard title="Instance status" icon="layers" loading={instancesPending} skeletonHeight={280}>
          <SegmentedMeter
            segments={[
              { key: "running", label: "Running", value: counts["RUNNING"] ?? 0, color: "success" },
                { key: "stopped", label: "Stopped", value: counts["STOPPED"] ?? 0, color: "chart-5" },
              { key: "creating", label: "Creating", value: counts["CREATING"] ?? 0, color: "chart-1" },
              { key: "error", label: "Error", value: counts["ERROR"] ?? 0, color: "destructive" },
            ]}
            format={(v) => v.toString()}
          />
        </ChartCard>
      </div>

      {/* ── Fleet health ─────────────────────────────────────── */}
      <div className="mt-10 grid gap-8 sm:grid-cols-3 lg:grid-cols-4">
        {health?.instances.map((inst: { instanceId: string; hostname: string | null; status: string | null; running: boolean | null; runningServices: number | null; totalServices: number | null }) => {
          const healthy = (inst.status ?? "").toUpperCase() === "RUNNING" && inst.running
          return (
            <ChartCard
              key={inst.instanceId}
              title={inst.hostname || inst.instanceId}
              loading={healthPending}
              error={health ? null : "Health unavailable"}
              skeletonHeight={180}
            >
              <div className="grid grid-cols-2 gap-4 pt-3">
                <div className="col-span-2 flex items-center justify-between p-4 rounded-lg border border-border-subtle bg-surface">
                  <span className="text-xs text-muted-foreground">Status</span>
                  <span className={cn(healthy ? "text-success" : "text-muted-foreground", "text-xs font-medium")}>
                    {inst.status || "—"}
                  </span>
                </div>
                <div className="col-span-1 flex items-center justify-end p-4 rounded-lg border border-border-subtle bg-surface">
                  <span className="text-xs text-muted-foreground">Services</span>
                  <span className="text-xs font-medium text-foreground tabular-nums">
                    {inst.runningServices ?? 0}/{inst.totalServices ?? 0}
                  </span>
                </div>
                <div className="col-span-2 flex items-center justify-between p-4 rounded-lg border border-border-subtle bg-surface">
                  <span className="text-xs text-muted-foreground">Health</span>
                  <TickGauge value={healthy ? 1 : 0.4} size={110} color={healthy ? "success" : "destructive"} />
                </div>
              </div>
            </ChartCard>
          )
        })}
        {health?.instances.length === 0 && (
          <div className="col-span-full rounded-lg border border-border-subtle bg-card p-12 text-center">
            <p className="text-sm text-text-muted">No instances yet. Deploy your first server to see fleet health.</p>
          </div>
        )}
      </div>

      {/* ── Usage by instance ────────────────────────────────── */}
      <ChartCard title="Usage by instance (last 24h)" icon="analytics" loading={summaryPending} skeletonHeight={340}>
        {summary ? (
          <DotProgressList
            items={summary.last24h.map((r: { instanceId: string; _avg: { cpuPct: number } }) => ({
              key: r.instanceId,
              label:
                summary.instances.find((i: { instanceId: string; hostname: string }) => i.instanceId === r.instanceId)?.hostname ||
                r.instanceId.slice(0, 8),
              value: r._avg.cpuPct ?? 0,
            }))}
            format={(v) => `${v.toFixed(1)}%`}
            color="chart-1"
          />
        ) : null}
      </ChartCard>

      {/* ── Refresh ──────────────────────────────────────────── */}
      <div className="mt-10 flex items-center justify-between">
        <button
          onClick={() => refetchSummary()}
          className="text-xs text-muted-foreground hover:text-accent underline underline-offset-4"
        >
          Refresh
        </button>
        <span className="text-xs text-text-muted">Data refreshes automatically.</span>
      </div>
    </Page>
  )
}
