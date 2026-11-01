"use client"

import Link from "next/link"
import { EmptyState, TableSkeleton } from "@/components/ui"
import { Page, PageHeader } from "@/components/app-shell/page"
import { usePlans } from "@/features/plans/plans"

export default function PlansPage() {
  const { data, isPending, error } = usePlans()

  if (isPending) return <TableSkeleton rows={4} columns={4} />
  if (error) {
    return (
      <Page width="wide">
        <PageHeader title="Plans" description="Available VPS plans." />
        <div className="rounded-lg border border-border-subtle bg-card p-5 max-w-2xl">
          <p className="text-text-muted">Failed to load plans.</p>
        </div>
      </Page>
    )
  }

  return (
    <Page width="wide">
      <PageHeader title="Plans" description="Available VPS plans with CPU, RAM, storage, and NGN pricing." />
      {(data?.length ?? 0) === 0 ? (
        <EmptyState title="No plans available" body="There are no plans available at the moment." />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border-subtle">
          <table className="w-full table-fixed border-collapse text-left">
            <thead className="bg-surface/50">
              <tr className="border-b border-border-subtle text-xs text-text-muted">
                <th scope="col" className="w-[24%] px-4 py-3 font-medium">Plan</th>
                <th scope="col" className="w-[16%] px-4 py-3 font-medium">CPU</th>
                <th scope="col" className="w-[16%] px-4 py-3 font-medium">RAM</th>
                <th scope="col" className="w-[16%] px-4 py-3 font-medium">Storage</th>
                <th scope="col" className="w-[16%] px-4 py-3 font-medium">Price</th>
                <th scope="col" className="w-24 px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-faint">
              {data.map((p) => (
                <tr key={p.id} className="transition-colors hover:bg-surface/40">
                  <td className="px-4 py-3">
                    <Link href={`/dashboard/plans/${p.id}`} className="font-mono text-sm font-medium text-text hover:text-accent">
                      {p.name}
                    </Link>
                    <p className="mt-1 text-xs text-text-muted">{p.slug}</p>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-text">{p.cpu} vCPU</td>
                  <td className="px-4 py-3 font-mono text-xs text-text">
                    {(p.ramMb / 1024).toFixed(1)} GB
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-text">{p.storageGb} GB</td>
                  <td className="px-4 py-3 font-mono text-xs text-text tabular-nums">₦{p.priceNgn}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                        p.status === "ACTIVE" ? "bg-success/10 text-success" : "bg-muted/50 text-muted-foreground"
                      }`}
                    >
                      {p.status}
                    </span>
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
