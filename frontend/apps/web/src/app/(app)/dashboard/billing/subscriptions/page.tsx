"use client"

import Link from "next/link"
import { EmptyState } from "@/components/ui"
import { Page, PageHeader } from "@/components/app-shell/page"
import { useSubscriptions } from "@/features/billing/billing"
import { StatusDot } from "@/components/ui/status-dot"

export default function SubscriptionsPage() {
  const { data, isPending, error } = useSubscriptions()

  if (isPending) {
    return (
      <Page width="wide">
        <PageHeader title="Subscriptions" description="Your active and past subscriptions." />
        <div className="rounded-lg border border-border-subtle bg-card p-5 h-64 flex items-center justify-center">
          <span className="text-text-muted">Loading subscriptions…</span>
        </div>
      </Page>
    )
  }
  if (error) {
    return (
      <Page width="wide">
        <PageHeader title="Subscriptions" description="Your active and past subscriptions." />
        <div className="rounded-lg border border-border-subtle bg-card p-5 max-w-2xl">
          <p className="text-text-muted">Failed to load subscriptions.</p>
        </div>
      </Page>
    )
  }

  return (
    <Page width="wide">
      <PageHeader title="Subscriptions" description="Manage your instance subscriptions and billing plans." />
      {(data?.length ?? 0) === 0 ? (
        <EmptyState
          title="No subscriptions"
          body="You don't have any active subscriptions. Launch an instance to create one."
          action={<Link href="/dashboard/instances/new" className="rounded-md border border-border-subtle bg-control px-4 py-2 text-sm font-medium hover:bg-surface/60">Create instance</Link>}
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border-subtle">
          <table className="w-full table-fixed border-collapse text-left">
            <thead className="bg-surface/50">
              <tr className="border-b border-border-subtle text-xs text-text-muted">
                <th scope="col" className="w-[24%] px-4 py-3 font-medium">Instance</th>
                <th scope="col" className="w-[20%] px-4 py-3 font-medium">Plan</th>
                <th scope="col" className="w-[16%] px-4 py-3 font-medium">Status</th>
                <th scope="col" className="w-[20%] px-4 py-3 font-medium">Next billing</th>
                <th scope="col" className="w-20 px-4 py-3 font-medium text-right">Price</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-faint">
              {data.map((s) => (
                <tr key={s.id} className="transition-colors hover:bg-surface/40">
                  <td className="px-4 py-3">
                    <Link href={`/dashboard/instances/${s.instanceId}`} className="font-mono text-sm text-text hover:text-accent">
                      {s.instance?.hostname ?? s.instanceId}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-sm text-text">{s.plan?.name ?? "—"}</span>
                    <p className="mt-0.5 text-xs text-text-muted">{s.plan?.slug}</p>
                  </td>
                  <td className="px-4 py-3">
                    <StatusDot status={s.status} />
                    <span className="ml-1.5 text-xs text-text-muted">{s.status}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-mono text-xs text-text-muted">{s.nextBillingDate ? new Date(s.nextBillingDate).toLocaleDateString("en-NG") : "—"}</span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-text tabular-nums text-right">
                    ₦{s.plan?.priceNgn?.toLocaleString("en-NG") ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Page>
  )
}
