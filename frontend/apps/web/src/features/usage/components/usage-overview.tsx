"use client"

import * as React from "react"

import { useUsageSummary, type UsageSummary } from "@/features/usage/usage"
import { Skeleton } from "@/components/ui/skeleton"
import { ErrorState } from "@/components/app-shell/error-state"

export function UsageOverview() {
  const { data, isPending, error, refetch } = useUsageSummary()

  if (error && !data) return <ErrorState title="Usage didn't load." onRetry={() => refetch()} />

  if (isPending || !data) {
    return (
      <div className="grid gap-6" aria-busy="true">
        <Skeleton className="h-12 rounded-xl" />
        <Skeleton className="h-48 rounded-xl" />
      </div>
    )
  }

  const running = data.instances.filter((i: { status: string }) => i.status.toUpperCase() === "RUNNING").length

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <div className="rounded-lg border border-border-subtle bg-card p-5">
        <p className="text-xs font-medium text-text-muted">Instances</p>
        <p className="mt-2 font-mono text-[22px] font-medium leading-none tracking-tight text-text tabular-nums">{data.instanceCount}</p>
        <p className="mt-2 text-xs text-text-muted">{running} running</p>
      </div>
      <div className="rounded-lg border border-border-subtle bg-card p-5">
        <p className="text-xs font-medium text-text-muted">Samples (last 24h)</p>
        <p className="mt-2 font-mono text-[22px] font-medium leading-none tracking-tight text-text tabular-nums">{data.last24h.length}</p>
        <p className="mt-2 text-xs text-text-muted">Per-instance averages</p>
      </div>
      <div className="rounded-lg border border-border-subtle bg-card p-5">
        <p className="text-xs font-medium text-text-muted">Latest avg CPU</p>
        <p className="mt-2 font-mono text-[22px] font-medium leading-none tracking-tight text-text tabular-nums">{data.last24h[0]?._avg.cpuPct ?? 0}%</p>
        <p className="mt-2 text-xs text-text-muted">Most recent sample</p>
      </div>
    </div>
  )
}
