"use client"

import * as React from "react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { StatusDot, EmptyState, TableSkeleton } from "@/components/ui"
import { PageHeader, LinkButton, SecondaryButton } from "@/components/dashboard"
import { toast } from "sonner"
import { ErrorState } from "@/components/error-state"
import { InstanceMenu } from "@/components/instance-menu"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { useInstances, useInstanceAction, useInstanceStart, useInstanceStop, useInstanceRestart, useDeleteInstance, type Instance } from "@/features/instances/instances"
import { errorMessage } from "@/lib/errors"
import { notifyError } from "@/lib/notify-error"

const STATUS_FILTERS = ["All", "Running", "Creating", "Degraded", "Stopped", "Error", "Suspended"] as const

function statusBucket(status: string): (typeof STATUS_FILTERS)[number] | "Other" {
  const key = status.trim().toUpperCase().replace(/[\s-]+/g, "_")
  if (key === "RUNNING" || key === "ACTIVE") return "Running"
  if (["CREATING", "BOOTING", "REBUILDING", "RESTARTING", "WAITLISTED", "PROVISIONING", "DELETING", "PENDING"].includes(key)) {
    return "Creating"
  }
  if (key === "DEGRADED" || key === "MAINTENANCE") return "Degraded"
  if (key === "STOPPED" || key === "STOPPING") return "Stopped"
  if (["ERROR", "FAILED", "OFFLINE", "DOWN"].includes(key)) return "Error"
  if (key === "SUSPENDED" || key === "PAUSED") return "Suspended"
  return "Other"
}

type ApiInstance = {
  id?: string
  hostname?: string
  status?: string
  plan?: string | { name?: string } | null
  ip?: string
  sshPort?: number
  os?: string
  image?: string
  createdAt?: string
  expiresAt?: string
  usage?: { cpu: number; ram: number; disk: number }
  quarantine?: { active?: boolean; reason?: string } | null
}

function normalizeInstance(i: ApiInstance): Instance {
  return {
    id: String(i.id ?? ""),
    hostname: String(i.hostname ?? ""),
    status: String((i as { containerStatus?: string }).containerStatus ?? i.status ?? ""),
    plan: typeof i.plan === "string" ? i.plan : String(i.plan?.name ?? ""),
    ip: String(i.ip ?? ""),
    sshHost: String(i.ip ?? ""),
    sshPort: i.sshPort ?? 22,
    os: String((i as { actualImage?: string }).actualImage ?? i.os ?? i.image ?? "").replace(/^nairacloud\/bootstrap:/, ""),
    createdAt: String(i.createdAt ?? ""),
    expiresAt: String(i.expiresAt ?? ""),
    usage: i.usage ?? { cpu: 0, ram: 0, disk: 0 },
    quarantine: i.quarantine ?? null,
  }
}

function formatDate(iso: string): string {
  const value = new Date(iso)
  if (Number.isNaN(value.getTime())) return "—"
  return value.toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" })
}

export default function InstancesPage() {
  const { data, isPending, error, refetch } = useInstances()
  const startInstance = useInstanceStart()
  const stopInstance = useInstanceStop()
  const restartInstance = useInstanceRestart()
  const actionInstance = useInstanceAction()
  const deleteInstance = useDeleteInstance()

  const [instances, setInstances] = useState<Instance[]>([])
  const [loading, setLoading] = useState(isPending)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [status, setStatus] = useState<(typeof STATUS_FILTERS)[number]>("All")
  const [q, setQ] = useState("")
  const [sort, setSort] = useState<"created" | "name">("created")
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [bulk, setBulk] = useState<"restart" | "stop" | "delete" | null>(null)

  useEffect(() => {
    if (data) {
      setInstances(data.items.map(normalizeInstance))
      setLoading(false)
      setLoadError(null)
    }
  }, [data])

  useEffect(() => {
    if (error) {
      setLoadError(errorMessage(error, "We couldn’t load your instances. Check your connection and try again."))
      setLoading(false)
    }
  }, [error])

  const runAction = async (id: string, action: "START" | "STOP" | "REBOOT") => {
    try {
      if (action === "START") await startInstance.mutateAsync(id)
      if (action === "STOP") await stopInstance.mutateAsync(id)
      if (action === "REBOOT") await actionInstance.mutateAsync({ id, action: "REBOOT" })
      toast.success(`Instance ${action.toLowerCase()} requested`)
      void refetch()
    } catch (err) {
      notifyError(err, `Failed to ${action.toLowerCase()} instance.`)
    }
  }

  const runBulk = async () => {
    const targets = instances.filter((i) => selected.has(i.id))
    try {
      for (const i of targets) {
        setInstances((prev) =>
          prev.map((ii) => (ii.id === i.id ? { ...ii, status: bulk === "restart" ? "PROVISIONING" : bulk === "stop" ? "STOPPING" : "DELETING" } : ii)),
        )
        if (bulk === "restart") await actionInstance.mutateAsync({ id: i.id, action: "REBOOT" })
        if (bulk === "stop") await stopInstance.mutateAsync(i.id)
        if (bulk === "delete") await deleteInstance.mutateAsync(i.id)
      }
      toast.success(bulk === "delete" ? `Deleted ${targets.length} instance${targets.length === 1 ? "" : "s"}` : `Action applied to ${targets.length} instance${targets.length === 1 ? "" : "s"}`)
      void refetch()
    } catch (err) {
      notifyError(err, "That bulk action didn’t finish. Try again.")
    }
    setSelected(new Set())
    setBulk(null)
  }

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return instances
      .filter((i) => (status === "All" ? true : statusBucket(i.status) === status))
      .filter((i) => !needle || i.hostname.toLowerCase().includes(needle) || i.ip.includes(needle))
      .sort((a, b) => (sort === "name" ? a.hostname.localeCompare(b.hostname) : new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()))
  }, [instances, status, q, sort])

  const allSelected = filtered.length > 0 && filtered.every((i) => selected.has(i.id))
  const toggleAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation()
    setSelected(allSelected ? new Set() : new Set(filtered.map((i) => i.id)))
  }
  const toggle = (e: React.ChangeEvent<HTMLInputElement>, id: string) => {
    e.stopPropagation()
    const next = new Set(selected)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelected(next)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Instances"
        description="Every virtual private server in your workspace. Open one to connect, inspect usage, or change its configuration."
        actions={
          <LinkButton href="/dashboard/instances/new">
            Create instance
          </LinkButton>
        }
      />

      {loading ? (
        <TableSkeleton rows={6} columns={5} />
      ) : loadError ? (
        <ErrorState
          title="Couldn’t load your instances"
          message={loadError}
          onRetry={() => {
            setLoading(true)
            void refetch()
          }}
          className="max-w-2xl"
        />
      ) : instances.length === 0 ? (
        <EmptyState
          title="No instances deployed"
          body="Create a server and it will appear here with its address, status, and plan."
          action={<LinkButton href="/dashboard/instances/new">Create instance</LinkButton>}
        />
      ) : (
        <>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md border border-border-secondary bg-control px-3 focus-within:border-border-hover sm:max-w-sm">
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search hostname or IP"
                aria-label="Search instances"
                className="w-full bg-transparent text-sm text-text placeholder:text-text-muted focus:outline-none"
              />
            </div>

            <label className="flex h-9 items-center gap-2 rounded-md border border-border-secondary bg-control px-3">
              <span className="text-xs text-text-muted">Status</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as (typeof STATUS_FILTERS)[number])}
                aria-label="Filter by status"
                className="appearance-none bg-transparent pr-4 text-sm text-text focus:outline-none"
              >
                {STATUS_FILTERS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>

            <label className="flex h-9 items-center gap-2 rounded-md border border-border-secondary bg-control px-3">
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as "created" | "name")}
                aria-label="Sort instances"
                className="appearance-none bg-transparent pr-4 text-sm text-text focus:outline-none"
              >
                <option value="created">Newest first</option>
                <option value="name">Name A-Z</option>
              </select>
            </label>

            {selected.size > 0 ? (
              <div className="flex items-center gap-2 sm:ml-auto">
                <span className="text-xs text-text-muted">{selected.size} selected</span>
                <SecondaryButton onClick={() => setBulk("restart")} className="h-9" disabled={startInstance.isPending}>
                  Restart
                </SecondaryButton>
                <SecondaryButton onClick={() => setBulk("stop")} className="h-9" disabled={stopInstance.isPending}>
                  Stop
                </SecondaryButton>
                <button
                  type="button"
                  onClick={() => setBulk("delete")}
                  disabled={deleteInstance.isPending}
                  className="press inline-flex h-9 items-center justify-center rounded-md border border-danger/40 px-3 text-xs font-medium text-danger transition-colors hover:bg-danger/10"
                >
                  Delete
                </button>
              </div>
            ) : null}
          </div>

          {filtered.length === 0 ? (
            <EmptyState title="No matching instances" body="Try a different search term or status filter." />
          ) : (
            <div className="overflow-hidden rounded-lg border border-border-subtle">
              <table className="w-full table-fixed border-collapse text-left">
                <caption className="sr-only">All instances in your workspace</caption>
                <thead className="bg-surface/50">
                  <tr className="border-b border-border-subtle text-xs text-text-muted">
                    <th scope="col" className="w-10 px-3 py-2.5">
                      <input
                        ref={useRef<HTMLInputElement>(null)}
                        type="checkbox"
                        aria-label="Select all instances"
                        checked={allSelected}
                        disabled={filtered.length === 0}
                        onChange={toggleAll}
                        className="h-4 w-4 cursor-pointer accent-accent disabled:cursor-not-allowed disabled:opacity-50"
                      />
                    </th>
                    <th scope="col" className="w-[32%] px-3 py-2.5 font-medium">Instance</th>
                    <th scope="col" className="w-[18%] px-3 py-2.5 font-medium">Status</th>
                    <th scope="col" className="hidden w-[18%] px-3 py-2.5 font-medium md:table-cell">Plan</th>
                    <th scope="col" className="hidden w-[20%] px-3 py-2.5 font-medium lg:table-cell">Address</th>
                    <th scope="col" className="hidden w-[12%] px-3 py-2.5 font-medium xl:table-cell">Created</th>
                    <th scope="col" className="w-12 px-2 py-2.5"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-faint">
                  {filtered.map((i) => {
                    const isSelected = selected.has(i.id)
                    return (
                      <tr key={i.id} className={isSelected ? "bg-nav-active/60" : "transition-colors hover:bg-surface/40"}>
                        <td className="px-3 py-3">
                          <input
                            type="checkbox"
                            aria-label={`Select ${i.hostname}`}
                            checked={isSelected}
                            onChange={(e) => toggle(e, i.id)}
                            className="h-4 w-4 cursor-pointer accent-accent"
                          />
                        </td>
                        <td className="min-w-0 px-3 py-3">
                          <Link href={`/dashboard/instances/${i.id}`} className="block min-w-0">
                            <span className="block truncate font-mono text-[13px] font-medium text-text hover:text-accent">{i.hostname}</span>
                            <span className="mt-0.5 block truncate text-[11px] text-text-muted">{i.os || "Instance"}</span>
                          </Link>
                        </td>
                        <td className="px-3 py-3">
                          <StatusDot status={i.status} />
                          {i.quarantine?.active ? <span className="mt-0.5 block text-[11px] text-destructive">Quarantined</span> : null}
                        </td>
                        <td className="hidden px-3 py-3 md:table-cell">
                          <span className="block truncate text-xs text-text-secondary">{i.plan || "—"}</span>
                        </td>
                        <td className="hidden px-3 py-3 lg:table-cell">
                          <span className="block truncate font-mono text-xs text-text-secondary" title={i.ip}>{i.ip || "—"}</span>
                        </td>
                        <td className="hidden px-3 py-3 text-xs text-text-muted xl:table-cell">{formatDate(i.createdAt)}</td>
                        <td className="px-2 py-3 text-right">
                          <InstanceMenu instance={i} onAction={(action) => runAction(i.id, action)} />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={bulk !== null}
        title={
          bulk === "delete"
            ? `Delete ${selected.size} instance${selected.size === 1 ? "" : "s"}?`
            : bulk === "stop"
              ? `Stop ${selected.size} instance${selected.size === 1 ? "" : "s"}?`
              : `Restart ${selected.size} instance${selected.size === 1 ? "" : "s"}?`
        }
        body={
          bulk === "delete"
            ? "All data on the selected instances is erased immediately and cannot be recovered. This action is irreversible."
            : bulk === "stop"
              ? "Selected instances will be stopped. You can start them again later."
              : "Running instances will restart; stopped ones will be brought back up."
        }
        confirmLabel={bulk === "delete" ? "Delete" : bulk === "stop" ? "Stop" : "Restart"}
        onClose={() => setBulk(null)}
        onConfirm={runBulk}
      />
    </div>
  )
}

