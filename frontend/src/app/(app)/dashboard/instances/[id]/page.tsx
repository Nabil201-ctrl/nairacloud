"use client"

import { useMemo } from "react"
import { notFound, useParams } from "next/navigation"

import { Page, PageHeader } from "@/components/app-shell/page"
import { CopyField } from "@/components/shared/copy-field"
import { StatusDot } from "@/components/ui/status-dot"
import { AreaTimeSeries, BarTimeSeries, ChartCard, TickGauge } from "@/components/charts"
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

const cpuSeries = [{ key: "cpuPct", label: "CPU %", color: "chart-1" as const }]
const ramSeries = [{ key: "ramMb", label: "RAM MB", color: "chart-2" as const }]
const diskSeries = [{ key: "diskGb", label: "Disk GB", color: "chart-3" as const }]
const networkSeries = [{ key: "networkMb", label: "Network MB", color: "chart-4" as const }]

export default function InstanceDetailPage() {
  const { id } = useParams<{ id: string }>()

  const { data: instance, isPending, error, refetch } = useInstance(id)
  const startInstance = useInstanceStart()
  const stopInstance = useInstanceStop()
  const restartInstance = useInstanceRestart()
  const actionInstance = useInstanceAction()
  const deleteInstance = useDeleteInstance()
  const health = useInstanceHealth(id)
  const metrics = useInstanceMetrics(id, "24h")

  const metricsData = useMemo(
    () =>
      metrics.data?.points.map((p) => ({
        date: p.timestamp ?? "",
        cpuPct: p.cpuPct ?? 0,
        ramMb: p.ramMb ?? 0,
        diskGb: p.diskGb ?? 0,
        networkMb: p.networkMb ?? 0,
      })) ?? [],
    [metrics.data],
  )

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

  const sshPort = instance.actualSshPort ?? instance.sshPort
  const connectionString = instance.ip
    ? `ssh ${sshPort ? `-p ${sshPort} ` : ""}root@${instance.ip}`
    : ""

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

      {/* Connection string */}
      <div className="mt-4 rounded-lg border border-border-subtle bg-card p-5">
        <p className="text-xs font-medium text-text-muted">Connection string</p>
        <div className="mt-2 max-w-2xl">
          <CopyField value={connectionString} label="SSH connection string" />
        </div>
        <p className="mt-2 text-xs text-text-muted">
          {connectionString
            ? "Run this from a terminal to connect to the instance."
            : "Available once the instance has an IP address."}
        </p>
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

      {/* Metrics graphs */}
      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="CPU usage (24h)"
          icon="cpu"
          loading={metrics.isPending}
          error={metrics.error}
          onRetry={() => void metrics.refetch()}
        >
          <AreaTimeSeries data={metricsData} series={cpuSeries} height={240} />
        </ChartCard>
        <ChartCard
          title="RAM usage (24h)"
          icon="activity"
          loading={metrics.isPending}
          error={metrics.error}
          onRetry={() => void metrics.refetch()}
        >
          <AreaTimeSeries data={metricsData} series={ramSeries} height={240} />
        </ChartCard>
        <ChartCard
          title="Disk usage (24h)"
          icon="database"
          loading={metrics.isPending}
          error={metrics.error}
          onRetry={() => void metrics.refetch()}
        >
          <BarTimeSeries data={metricsData} series={diskSeries} height={240} />
        </ChartCard>
        <ChartCard
          title="Network usage (24h)"
          icon="network"
          loading={metrics.isPending}
          error={metrics.error}
          onRetry={() => void metrics.refetch()}
        >
          <BarTimeSeries data={metricsData} series={networkSeries} height={240} />
        </ChartCard>
      </div>
    </Page>
  )
}
