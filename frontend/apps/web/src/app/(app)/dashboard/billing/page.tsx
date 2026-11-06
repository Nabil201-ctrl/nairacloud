"use client"

import * as React from "react"
import Link from "next/link"
import { EmptyState } from "@/components/ui"
import { Page, PageHeader } from "@/components/app-shell/page"
import { usePaymentMethods, useDeletePaymentMethod, type PaymentMethod } from "@/features/billing/billing"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { toast } from "sonner"

export default function BillingPage() {
  const { data: paymentMethods, isPending: pmPending } = usePaymentMethods()
  const deletePaymentMethod = useDeletePaymentMethod()

  return (
    <Page width="wide">
      <PageHeader title="Billing" description="Manage your payment methods and billing history." />

      <div className="mt-8 rounded-lg border border-border-subtle bg-card p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-text">Payment methods</h3>
        </div>
        {pmPending ? (
          <p className="text-text-muted">Loading payment methods…</p>
        ) : (paymentMethods?.length ?? 0) === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <EmptyState title="No payment methods" body="Add a payment method." />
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
              {(paymentMethods ?? []).map((pm: PaymentMethod) => (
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
    </Page>
  )
}
