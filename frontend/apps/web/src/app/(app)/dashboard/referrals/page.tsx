"use client"

import * as React from "react"
import Link from "next/link"
import { EmptyState } from "@/components/ui"
import { Page, PageHeader } from "@/components/app-shell/page"
import { useReferrals } from "@/features/referrals/referrals"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"

export default function ReferralsPage() {
  const { data, isPending, error } = useReferrals()

  if (isPending) {
    return (
      <Page width="wide">
        <PageHeader title="Referrals" description="Your referral program stats and history." />
        <div className="rounded-lg border border-border-subtle bg-card p-5 h-64 flex items-center justify-center">
          <span className="text-text-muted">Loading referral data…</span>
        </div>
      </Page>
    )
  }
  if (error) {
    return (
      <Page width="wide">
        <PageHeader title="Referrals" description="Your referral program stats and history." />
        <div className="rounded-lg border border-border-subtle bg-card p-5 max-w-2xl">
          <p className="text-text-muted">Failed to load referral data.</p>
        </div>
      </Page>
    )
  }

  return (
    <Page width="wide">
      <PageHeader
        title="Referrals"
        description="Invite others to nairacloud and earn credit when they deploy."
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-border-subtle bg-card p-5">
          <p className="text-xs font-medium text-text-muted">Referral code</p>
          <p className="mt-2 font-mono text-sm text-text">{data?.referralCode ?? "—"}</p>
        </div>
        <div className="rounded-lg border border-border-subtle bg-card p-5">
          <p className="text-xs font-medium text-text-muted">Total signups</p>
          <p className="mt-2 font-mono text-[22px] font-medium leading-none tracking-tight text-text tabular-nums">{data?.stats?.totalSignups ?? 0}</p>
        </div>
        <div className="rounded-lg border border-border-subtle bg-card p-5">
          <p className="text-xs font-medium text-text-muted">Total earned</p>
          <p className="mt-2 font-mono text-[22px] font-medium leading-none tracking-tight text-text tabular-nums">₦{data?.stats?.totalEarned?.toLocaleString("en-NG") ?? "0"}</p>
        </div>
      </div>
      <div className="mt-8 rounded-lg border border-border-subtle bg-card p-5">
        <h3 className="text-sm font-semibold text-text mb-4">Your referral link</h3>
        <div className="flex items-center gap-2">
          <Input value={`${typeof window !== "undefined" ? window.location.origin : ""}/r/${data?.referralCode ?? ""}`} readOnly className="flex-1" />
          <Button size="sm">Copy</Button>
        </div>
        <p className="mt-3 text-xs text-text-muted">Share this link with friends. When they sign up and deploy, you both earn credit.</p>
      </div>
      <div className="mt-8 rounded-lg border border-border-subtle bg-card p-5">
        <h3 className="text-sm font-semibold text-text mb-4">Referral history</h3>
        {(data?.history?.length ?? 0) === 0 ? (
          <EmptyState title="No referral activity" body="Your referral history will appear here once someone signs up with your code." />
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-xs text-text-muted border-b border-border-faint">
                <th className="px-4 py-3 font-medium">User</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Amount</th>
                <th className="px-4 py-3 font-medium text-right">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-faint">
              {data.history.map((h) => (
                <tr key={h.id} className="px-4 py-3">
                  <td className="font-mono text-xs text-text">{h.user}</td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium bg-success/10 text-success">
                      {h.status}
                    </span>
                  </td>
                  <td className="font-mono text-xs text-text">₦{h.amount.toLocaleString("en-NG")}</td>
                  <td className="font-mono text-xs text-text-muted text-right">{new Date(h.date).toLocaleDateString("en-NG")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Page>
  )
}
