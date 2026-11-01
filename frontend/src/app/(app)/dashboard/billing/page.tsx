"use client"

import * as React from "react"
import Link from "next/link"
import { EmptyState } from "@/components/ui"
import { Page, PageHeader } from "@/components/app-shell/page"
import { useWallet, useFundWallet, useVerifyWallet, usePaymentMethods, useDeletePaymentMethod } from "@/features/billing/billing"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { toast } from "sonner"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import * as z from "zod"

const fundSchema = z.object({
  amount: z.coerce.number().positive("Enter a valid amount"),
})

export default function BillingPage() {
  const { data, isPending, error } = useWallet()
  const fundWallet = useFundWallet()
  const verifyWallet = useVerifyWallet()
  const [open, setOpen] = React.useState(false)

  const form = useForm({
    resolver: zodResolver(fundSchema),
    defaultValues: { amount: 1 },
  })

  if (isPending) {
    return (
      <Page width="wide">
        <PageHeader title="Billing" description="Wallet balance, transactions, and payment methods." />
        <div className="rounded-lg border border-border-subtle bg-card p-5 h-64 flex items-center justify-center">
          <span className="text-text-muted">Loading wallet…</span>
        </div>
      </Page>
    )
  }
  if (error) {
    return (
      <Page width="wide">
        <PageHeader title="Billing" description="Wallet balance, transactions, and payment methods." />
        <div className="rounded-lg border border-border-subtle bg-card p-5 max-w-2xl">
          <p className="text-text-muted">Failed to load wallet.</p>
        </div>
      </Page>
    )
  }

  const balance = data?.balance ?? 0
  const { data: paymentMethods, isPending: pmPending } = usePaymentMethods()
  const deletePaymentMethod = useDeletePaymentMethod()

  const onSubmit = async (values: z.infer<typeof fundSchema>) => {
    try {
      await fundWallet.mutateAsync(values)
      setOpen(false)
      form.reset()
      toast.success("Wallet funded")
    } catch {
      // error handled by sonner toast in mutation or fallback
    }
  }

  return (
    <Page width="wide">
      <PageHeader
        title="Billing"
        description="Manage your wallet balance, payment methods, and billing history."
        actions={
          <DialogTrigger>
            <Button variant="outline">Fund wallet</Button>
          </DialogTrigger>
        }
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-border-subtle bg-card p-5">
          <p className="text-xs font-medium text-text-muted">Wallet balance</p>
          <p className="mt-2 font-mono text-[28px] font-medium leading-none tracking-tight text-text tabular-nums">₦{balance.toLocaleString("en-NG")}</p>
        </div>
        <div className="rounded-lg border border-border-subtle bg-card p-5">
          <p className="text-xs font-medium text-text-muted">Currency</p>
          <p className="mt-2 text-sm text-text">NGN (Naira)</p>
        </div>
        <div className="rounded-lg border border-border-subtle bg-card p-5">
          <p className="text-xs font-medium text-text-muted">Payment provider</p>
          <p className="mt-2 text-sm text-text">Paystack</p>
        </div>
      </div>
      <div className="mt-8 rounded-lg border border-border-subtle bg-card p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-text">Payment methods</h3>
        </div>
        {pmPending ? (
          <p className="text-text-muted">Loading payment methods…</p>
        ) : (paymentMethods?.length ?? 0) === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <EmptyState title="No payment methods" body="Add a payment method to fund your wallet." />
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-xs text-text-muted border-b border-border-faint">
                <th className="px-4 py-3 font-medium">Card</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium text-right">Default</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-faint">
              {(paymentMethods ?? []).map((pm) => (
                <tr key={pm.id} className="px-4 py-3">
                  <td className="font-mono text-xs text-text">•••• {pm.last4}</td>
                  <td className="text-xs text-text-muted">{pm.cardType ?? "Card"}</td>
                  <td className="text-xs text-right">
                    {pm.isDefault ? (
                      <span className="inline-flex items-center rounded-full px-2 py-0.5 bg-success/10 text-success text-xs">Default</span>
                    ) : (
                      <span className="text-xs text-text-muted">—</span>
                    )}
                  </td>
                  <td className="text-xs text-right">
                    <button
                      onClick={() => void deletePaymentMethod.mutate(pm.id)}
                      disabled={deletePaymentMethod.isPending}
                      className="text-xs text-destructive hover:underline"
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Fund wallet</DialogTitle>
            <DialogDescription>Add funds to your wallet via Paystack.</DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4 pt-4">
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-text">Amount (NGN)</label>
              <Input {...form.register("amount")} type="number" placeholder="5000" />
              {form.formState.errors.amount && <span className="text-xs text-destructive">{form.formState.errors.amount.message}</span>}
            </div>
            <Button type="submit" disabled={fundWallet.isPending} className="w-full">
              {fundWallet.isPending ? "Funding…" : "Fund wallet"}
            </Button>
            <Button
              type="button"
              onClick={() => void verifyWallet.mutateAsync({ reference: "" })}
              variant="outline"
              className="w-full"
            >
              Verify payment
            </Button>
          </form>
        </DialogContent>
      </Dialog>
      <div className="mt-8 rounded-lg border border-border-subtle bg-card p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-text">Recent transactions</h3>
          <Link href="/dashboard/billing/invoices" className="text-sm font-medium text-accent hover:text-accent-hover">
            View all invoices
          </Link>
        </div>
        {(data?.transactions?.length ?? 0) === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <EmptyState title="No transactions yet" body="Fund your wallet to start deploying instances." />
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-xs text-text-muted border-b border-border-faint">
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium text-right">Amount</th>
                <th className="px-4 py-3 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-faint">
              {data.transactions.slice(0, 5).map((t) => (
                <tr key={t.id} className="px-4 py-3">
                  <td className="font-mono text-xs text-text-muted">{new Date(t.date).toLocaleDateString("en-NG")}</td>
                  <td className="text-xs text-text">{t.type}</td>
                  <td className="font-mono text-xs text-text tabular-nums text-right">
                    {t.type === "CREDIT" ? "+" : "-"}{t.amount.toLocaleString("en-NG")}
                  </td>
                  <td className="text-xs text-right">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 ${
                        t.status === "SUCCESS" || t.status === "COMPLETED"
                          ? "bg-success/10 text-success"
                          : t.status === "PENDING"
                            ? "bg-warning/10 text-warning"
                            : "bg-destructive/10 text-destructive"
                      }`}
                    >
                      {t.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Page>
  )
}
