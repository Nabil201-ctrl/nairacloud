import type { Metadata } from "next"

import { Page, PageHeader } from "@/components/app-shell/page"
import { apiFetch } from "@/lib/api-client"
import { planListSchema } from "@/features/plans/plans"
import { z } from "zod"

export const metadata: Metadata = {
  title: "Overview",
}

const instanceSchema = z.object({
  id: z.string(),
  hostname: z.string(),
  status: z.string(),
  plan: z.unknown().nullable(),
  ip: z.string().nullable(),
  createdAt: z.string().nullable(),
})

type Instance = { id: string; hostname: string; status: string; plan: string; ip: string; createdAt: string }

const planSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  priceNgn: z.number(),
})

type Plan = z.infer<typeof planSchema>

function planNameOf(plan: unknown): string {
  if (typeof plan === "string") return plan
  if (plan && typeof plan === "object" && "name" in plan) return String((plan as { name: unknown }).name)
  return ""
}

function isActive(status: string): boolean {
  const key = status.trim().toUpperCase()
  return ["RUNNING", "CREATING", "BOOTING", "RESTARTING", "REBUILDING", "WAITLISTED"].includes(key)
}

export default async function OverviewPage() {
  const [insts, plans] = await Promise.all([
    apiFetch<{ items: z.infer<typeof instanceSchema>[] }>("/v1/instances", {
      schema: z.object({ items: z.array(instanceSchema) }),
    }),
    apiFetch<Plan[]>("/v1/plans", { schema: planListSchema }),
  ])

  const instances: Instance[] = (insts.items ?? []).map((i) => ({
    id: String(i.id ?? ""),
    hostname: String(i.hostname ?? ""),
    status: String(i.status ?? ""),
    plan: planNameOf(i.plan),
    ip: String(i.ip ?? ""),
    createdAt: String(i.createdAt ?? ""),
  }))
  const running = instances.filter((i) => isActive(i.status))
  const planFor = (name: string) => plans.find((p) => p.slug === name.toLowerCase() || p.name.toLowerCase() === name.toLowerCase())
  const monthlySpend = running.reduce((s, i) => s + (planFor(i.plan)?.priceNgn ?? 0), 0)

  return (
    <Page width="wide">
      <PageHeader title="Overview" description="Your instances and their current state." />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-lg border border-border-subtle bg-card p-5">
          <p className="text-xs font-medium text-text-muted">Running instances</p>
          <p className="mt-2 font-mono text-[22px] font-medium leading-none tracking-tight text-text tabular-nums">{running.length}</p>
          <p className="mt-2 text-xs text-text-muted">{instances.length} total</p>
        </div>
        <div className="rounded-lg border border-border-subtle bg-card p-5">
          <p className="text-xs font-medium text-text-muted">Monthly run rate</p>
          <p className="mt-2 font-mono text-[22px] font-medium leading-none tracking-tight text-text tabular-nums">₦{monthlySpend}</p>
          <p className="mt-2 text-xs text-text-muted">Active plans only</p>
        </div>
        <div className="rounded-lg border border-border-subtle bg-card p-5">
          <p className="text-xs font-medium text-text-muted">Plans available</p>
          <p className="mt-2 font-mono text-[22px] font-medium leading-none tracking-tight text-text tabular-nums">{plans.length}</p>
          <p className="mt-2 text-xs text-text-muted">Public catalog</p>
        </div>
      </div>
    </Page>
  )
}
