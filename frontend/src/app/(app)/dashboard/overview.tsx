"use client"

import { Page, PageHeader } from "@/components/app-shell/page"
import { useInstances } from "@/features/instances/instances"

function isActive(status: string | null): boolean {
  const key = (status ?? "").trim().toUpperCase()
  return ["RUNNING", "CREATING", "BOOTING", "RESTARTING", "REBUILDING", "WAITLISTED"].includes(key)
}

export function Overview() {
  const { data: instanceList, isPending: instancesPending } = useInstances()

  const instances = instanceList?.items ?? []
  const running = instances.filter((instance) => isActive(instance.status))

  return (
    <Page width="wide">
      <PageHeader title="Overview" description="Your instances and their current state." />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-lg border border-border-subtle bg-card p-5">
          <p className="text-xs font-medium text-text-muted">Running instances</p>
          <p className="mt-2 font-mono text-[22px] font-medium leading-none tracking-tight text-text tabular-nums">
            {instancesPending ? "—" : running.length}
          </p>
          <p className="mt-2 text-xs text-text-muted">{instancesPending ? "Loading…" : `${instances.length} total`}</p>
        </div>
      </div>
    </Page>
  )
}
