"use client"

import { useMemo } from "react"
import { notFound } from "next/navigation"

import { Page, PageHeader } from "@/components/app-shell/page"
import { StatusDot } from "@/components/ui/status-dot"
import { AreaTimeSeries, ChartCard, TickGauge } from "@/components/charts"
import { chartColor } from "@/components/charts/types"
import {
  useInstance,
  useInstanceAction,
  useInstanceStart,
  useInstanceStop,
  useInstanceRestart,
  useDeleteInstance,
  useInstanceHealth,
  useInstanceMetrics,
  type Instance,
} from "@/features/instances/instances"

const metricsSeries = [
  { key: "cpuPct", label: "CPU %", color: "chart-1" as const },
  { key: "ramMb", label: "RAM MB", color: "chart-2" as const },
]

export default function InstanceDetailPage({ params }: { params: { id: string } }) {
  const { id } = params

  const { data: instance, isPending, error, refetch } = useInstance(id)
  const startInstance = useInstanceStart()
  const stopInstance = useInstanceStop()
  const restartInstance = useInstanceRestart()
  const actionInstance = useInstanceAction()
  const deleteInstance = useDeleteInstance()
  const health = useInstanceHealth(id)
  const metrics = useInstanceMetrics(id, "24h")

  if (error && !instance) return notFound()
  if (!instance || isPending) {
    return (
      <Page width="wide">
        <PageHeader title="Instance" description="Loading…" />
        <div className="rounded-lg border border-border-subtle bg-card p-5 h-64 flex items-center justify-center">
          <span className="text-text-muted">Loading instance…</span>
        </div>
      </Page>
    )
  }

  const isActive = ["RUNNING", "CREATING", "BOOTING", "RESTARTING", "REBUILDING", "WAITLISTED"].includes((instance.status ?? "").toUpperCase())

  const handleAction = async (action: "START" | "STOP" | "REBOOT") => {
    try {
      if (action === "START") await startInstance.mutateAsync(id)
      if (action === "STOP") await stopInstance.mutateAsync(id)
      if (action === "REBOOT") await actionInstance.mutateAsync({ id, action: { action: "REBOOT" } })
      void refetch()
    } catch {
      // errors handled by toast in mutations
    }
  }

  const metricsData = useMemo(
    () =>
      metrics.data?.points.map((p) => ({
        date: p.timestamp ?? "",
        cpuPct: p.cpuPct ?? 0,
        ramMb: p.ramMb ?? 0,
      })) ?? [],
    [metrics.data],
  )

  return (
    <Page width="wide">
      <PageHeader
        title={instance.hostname}
        description={`Instance ${instance.id} — ${instance.status}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isActive ? (
              <button
                onClick={() => void handleAction("STOP")}
                className="inline-flex items-center rounded-md border border-border-subtle bg-control px-4 py-2 text-sm font-medium transition-colors hover:bg-surface/60"
              >
                Stop
              </button>
            ) : (
              <button
                onClick={() => void handleAction("START")}
                className="inline-flex items-center rounded-md border border-border-subtle bg-control px-4 py-2 text-sm font-medium transition-colors hover:bg-surface/60"
              >
                Start
              </button>
            )}
            <button
              onClick={() => void handleAction("REBOOT")}
              className="inline-flex items-center rounded-md border border-border-subtle bg-control px-4 py-2 text-sm font-medium transition-colors hover:bg-surface/60"
            >
              Restart
            </button>
            <button
              onClick={() => deleteInstance.mutate(id)}
              className="inline-flex items-center rounded-md border border-danger/40 px-4 py-2 text-sm font-medium text-danger transition-colors hover:bg-danger/10"
            >
              Delete
            </button>
          </div>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-lg border border-border-subtle bg-card p-5">
          <p className="text-xs font-medium text-text-muted">Status</p>
          <div className="mt-2 flex items-center gap-2">
            <StatusDot status={instance.status ?? ""} />
            <span className="font-mono text-xs text-text">{instance.status ?? ""}</span>
          </div>
        </div>
        <div className="rounded-lg border border-border-subtle bg-card p-5">
          <p className="text-xs font-medium text-text-muted">IP address</p>
          <p className="mt-2 font-mono text-sm text-text">{instance.ip ?? "—"}</p>
        </div>
        <div className="rounded-lg border border-border-subtle bg-card p-5">
          <p className="text-xs font-medium text-text-muted">SSH port</p>
          <p className="mt-2 font-mono text-sm text-text">{instance.sshPort?.toString() ?? "—"}</p>
        </div>
        <div className="rounded-lg border border-border-subtle bg-card p-5">
          <p className="text-xs font-medium text-text-muted">Plan</p>
          <p className="mt-2 text-sm text-text">{instance.plan?.name ?? "—"}</p>
          <p className="mt-1 text-xs text-text-muted">
            {instance.plan?.cpu} vCPU · {((instance.plan?.ramMb ?? 0) / 1024).toFixed(1)} GB RAM · {instance.plan?.storageGb ?? 0} GB disk
          </p>
        </div>
        <div className="rounded-lg border border-border-subtle bg-card p-5">
          <p className="text-xs font-medium text-text-muted">Region</p>
          <p className="mt-2 text-sm text-text">{instance.node?.region ?? "—"}</p>
        </div>
        <div className="rounded-lg border border-border-subtle bg-card p-5">
          <p className="text-xs font-medium text-text-muted">Provider</p>
          <p className="mt-2 text-sm text-text">{instance.node?.provider ?? "—"}</p>
        </div>
      </div>

      {/* Health gauge */}
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-border-subtle bg-card p-5">
          <h3 className="text-sm font-semibold text-text mb-3">Health</h3>
          {health.data ? (
            <>
              <TickGauge value={health.data.status === "healthy" ? 100 : health.data.status === "degraded" ? 50 : 0} label={health.data.status} />
              <p className="mt-2 text-xs text-text-muted">{health.data.services.length} services</p>
            </>
          ) : (
            <p className="text-xs text-text-muted">Loading health…</p>
          )}
        </div>
      </div>

      {/* Metrics graph */}
      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <ChartCard title="Instance metrics (24h)">
          <AreaTimeSeries data={metricsData} series={metricsSeries} height={260} />
        </ChartCard>
      </div>
    </Page>
  )
}
