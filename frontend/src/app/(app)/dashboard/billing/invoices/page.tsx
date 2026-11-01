"use client"

import Link from "next/link"
import { EmptyState } from "@/components/ui"
import { Page, PageHeader } from "@/components/app-shell/page"
import { useInvoices } from "@/features/billing/billing"
import { StatusDot } from "@/components/ui/status-dot"

export default function InvoicesPage() {
  const { data, isPending, error } = useInvoices()

  if (isPending) {
    return (
      <Page width="wide">
        <PageHeader title="Invoices" description="Your billing invoices and payment history." />
        <div className="rounded-lg border border-border-subtle bg-card p-5 h-64 flex items-center justify-center">
          <span className="text-text-muted">Loading invoices…</span>
        </div>
      </Page>
    )
  }
  if (error) {
    return (
      <Page width="wide">
        <PageHeader title="Invoices" description="Your billing invoices and payment history." />
        <div className="rounded-lg border border-border-subtle bg-card p-5 max-w-2xl">
          <p className="text-text-muted">Failed to load invoices.</p>
        </div>
      </Page>
    )
  }

  return (
    <Page width="wide">
      <PageHeader title="Invoices" description="View, download, and pay your billing invoices." />
      {(data?.items?.length ?? 0) === 0 ? (
        <EmptyState title="No invoices" body="Invoices will appear here once you have billable activity." />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border-subtle">
          <table className="w-full table-fixed border-collapse text-left">
            <thead className="bg-surface/50">
              <tr className="border-b border-border-subtle text-xs text-text-muted">
                <th scope="col" className="w-[20%] px-4 py-3 font-medium">Invoice #</th>
                <th scope="col" className="w-[24%] px-4 py-3 font-medium">Subscription</th>
                <th scope="col" className="w-[20%] px-4 py-3 font-medium">Status</th>
                <th scope="col" className="w-[16%] px-4 py-3 font-medium">Due date</th>
                <th scope="col" className="w-20 px-4 py-3 font-medium text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-faint">
              {data.items.map((inv) => (
                <tr key={inv.id} className="transition-colors hover:bg-surface/40">
                  <td className="px-4 py-3">
                    <span className="font-mono text-sm text-text">{inv.number}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-sm text-text-muted">{inv.subscriptionId ?? "—"}</span>
                  </td>
                  <td className="px-4 py-3">
                    <StatusDot status={inv.status} />
                    <span className="ml-1.5 text-xs text-text-muted">{inv.status}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-mono text-xs text-text-muted">{new Date(inv.dueDate).toLocaleDateString("en-NG")}</span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-text tabular-nums text-right">
                    ₦{inv.amountNgn.toLocaleString("en-NG")}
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
