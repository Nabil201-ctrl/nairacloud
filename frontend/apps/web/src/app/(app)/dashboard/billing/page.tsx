"use client"

import Link from "next/link"
import type { ReactNode } from "react"
import { toast } from "sonner"

import { Page, PageHeader } from "@/components/app-shell/page"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { StatusDot } from "@/components/ui"
import { Icon } from "@/components/shared/icon"
import { cn } from "@/lib/utils"
import { ngn } from "@/lib/plans"
import { formatRelativeTime } from "@/lib/format"
import {
  useDeletePaymentMethod,
  useInvoices,
  usePaymentMethods,
  useSubscriptions,
  useWallet,
  type PaymentMethod,
} from "@/features/billing/billing"

function formatDay(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })
}

function StatCard({
  icon,
  label,
  value,
  hint,
  loading,
}: {
  icon: Parameters<typeof Icon>[0]["name"]
  label: string
  value: ReactNode
  hint: ReactNode
  loading?: boolean
}) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm text-text-muted">
          <Icon name={icon} size="sm" /> {label}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-medium tracking-tight tabular-nums text-text">
          {loading ? <span className="text-text-muted">—</span> : value}
        </div>
        <p className="text-xs text-text-muted">{hint}</p>
      </CardContent>
    </Card>
  )
}

function SectionEmpty({ icon, title, body }: { icon: Parameters<typeof Icon>[0]["name"]; title: string; body: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 px-6 py-12 text-center">
      <Icon name={icon} size="lg" className="mb-2 text-text-muted" />
      <p className="text-sm font-medium text-text">{title}</p>
      <p className="max-w-xs text-xs text-text-muted">{body}</p>
    </div>
  )
}

export default function BillingPage() {
  const { data: paymentMethods, isPending: pmPending } = usePaymentMethods()
  const { data: wallet, isPending: walletPending } = useWallet()
  const { data: subscriptions, isPending: subsPending } = useSubscriptions()
  const { data: invoices, isPending: invoicesPending } = useInvoices()
  const deletePaymentMethod = useDeletePaymentMethod()

  const methods = paymentMethods ?? []
  const subs = subscriptions ?? []
  const invoiceItems = invoices?.items ?? []
  const transactions = wallet?.transactions ?? []

  const activeSubs = subs.filter((s) => (s.status ?? "").toUpperCase() === "ACTIVE").length
  const unpaidInvoices = invoiceItems.filter(
    (i) => !["PAID", "VOID", "CANCELLED"].includes((i.status ?? "").toUpperCase()),
  )
  const unpaidTotal = unpaidInvoices.reduce((sum, i) => sum + i.amountNgn, 0)
  const defaultMethod = methods.find((m) => m.isDefault) ?? methods[0]
  const recentInvoices = invoiceItems.slice(0, 5)
  const recentTransactions = transactions.slice(0, 5)

  return (
    <Page width="wide">
      <PageHeader
        title="Billing"
        description="Your balance, subscriptions, invoices, and payment methods in one place."
        actions={
          <Link
            href="/dashboard/billing/invoices"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border-subtle bg-control px-4 text-sm font-medium text-text transition-colors hover:bg-surface/60"
          >
            <Icon name="file-text" size="sm" /> Invoices
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon="gauge"
          label="Wallet balance"
          value={ngn(wallet?.balance ?? 0)}
          hint="Available for checkouts"
          loading={walletPending}
        />
        <StatCard
          icon="layers"
          label="Active subscriptions"
          value={activeSubs}
          hint={`${subs.length} total`}
          loading={subsPending}
        />
        <StatCard
          icon="file-text"
          label="Outstanding"
          value={ngn(unpaidTotal)}
          hint={`${unpaidInvoices.length} unpaid invoice${unpaidInvoices.length === 1 ? "" : "s"}`}
          loading={invoicesPending}
        />
        <StatCard
          icon="key-round"
          label="Default card"
          value={defaultMethod ? `•••• ${defaultMethod.last4 ?? "••••"}` : "None"}
          hint={defaultMethod ? (defaultMethod.bank ?? defaultMethod.cardType ?? "Card") : "Add one at checkout"}
          loading={pmPending}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Icon name="file-text" size="sm" /> Recent invoices
            </CardTitle>
            <Link href="/dashboard/billing/invoices" className="text-xs font-medium text-brand-ink hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {invoicesPending ? (
              <p className="px-6 py-10 text-center text-sm text-text-muted">Loading invoices…</p>
            ) : recentInvoices.length === 0 ? (
              <SectionEmpty
                icon="file-text"
                title="No invoices yet"
                body="Invoices will appear here once you have billable activity."
              />
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="bg-surface/40 text-xs text-text-muted">
                  <tr>
                    <th scope="col" className="px-6 py-2.5 font-medium">Invoice</th>
                    <th scope="col" className="px-3 py-2.5 font-medium">Status</th>
                    <th scope="col" className="px-3 py-2.5 font-medium">Due</th>
                    <th scope="col" className="px-6 py-2.5 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-faint">
                  {recentInvoices.map((invoice) => (
                    <tr key={invoice.id} className="transition-colors hover:bg-surface/40">
                      <td className="px-6 py-3 font-mono text-xs text-text">{invoice.number}</td>
                      <td className="px-3 py-3">
                        <span className="flex items-center gap-1.5">
                          <StatusDot status={invoice.status} />
                          <span className="text-xs text-text-muted">{invoice.status}</span>
                        </span>
                      </td>
                      <td className="px-3 py-3 text-xs text-text-muted">{formatDay(invoice.dueDate)}</td>
                      <td className="px-6 py-3 text-right font-mono text-xs tabular-nums text-text">
                        {ngn(invoice.amountNgn)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Icon name="activity" size="sm" /> Wallet activity
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {walletPending ? (
              <p className="px-6 py-10 text-center text-sm text-text-muted">Loading activity…</p>
            ) : recentTransactions.length === 0 ? (
              <SectionEmpty
                icon="activity"
                title="No wallet activity"
                body="Top-ups and debits will show up here."
              />
            ) : (
              <ul className="divide-y divide-border-faint">
                {recentTransactions.map((txn) => {
                  const credit = txn.type === "CREDIT"
                  return (
                    <li key={txn.id} className="flex items-center justify-between gap-3 px-6 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm text-text">
                          {txn.description || (credit ? "Wallet top-up" : "Wallet debit")}
                        </p>
                        <p className="text-xs text-text-muted">{formatRelativeTime(txn.date)}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p
                          className={cn(
                            "font-mono text-sm tabular-nums",
                            credit ? "text-success" : "text-text",
                          )}
                        >
                          {credit ? "+" : "−"}
                          {ngn(Math.abs(txn.amount))}
                        </p>
                        <p className="text-[11px] text-text-muted">{txn.status}</p>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <div className="grid gap-0.5">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Icon name="key-round" size="sm" /> Payment methods
            </CardTitle>
            <p className="text-xs text-text-muted">Cards used for instance checkouts and wallet top-ups.</p>
          </div>
        </CardHeader>
        <CardContent>
          {pmPending ? (
            <p className="py-6 text-center text-sm text-text-muted">Loading payment methods…</p>
          ) : methods.length === 0 ? (
            <SectionEmpty
              icon="key-round"
              title="No payment methods"
              body="Add a card during checkout and it will appear here for faster payments."
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {methods.map((method: PaymentMethod) => (
                <div
                  key={method.id}
                  className="flex flex-col gap-4 rounded-xl border border-border-subtle bg-surface/30 p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border-faint bg-card text-text-muted">
                        <Icon name="key-round" size="md" />
                      </span>
                      <div className="min-w-0">
                        <p className="font-mono text-sm text-text">•••• {method.last4 ?? "••••"}</p>
                        <p className="truncate text-xs text-text-muted">
                          {[method.cardType, method.bank].filter(Boolean).join(" · ") || "Card"}
                        </p>
                      </div>
                    </div>
                    {method.isDefault && (
                      <Badge variant="secondary" className="bg-success/10 text-success">
                        Default
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-text-muted">
                      Expires{" "}
                      {method.expMonth && method.expYear ? `${method.expMonth}/${method.expYear}` : "—"}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`Remove card ending ${method.last4 ?? ""}`}
                      disabled={deletePaymentMethod.isPending}
                      onClick={() =>
                        deletePaymentMethod.mutate(method.id, {
                          onSuccess: () => toast.success("Payment method removed"),
                          onError: () => toast.error("Couldn’t remove payment method"),
                        })
                      }
                    >
                      <Icon name="trash" size="sm" className="text-text-muted" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </Page>
  )
}
