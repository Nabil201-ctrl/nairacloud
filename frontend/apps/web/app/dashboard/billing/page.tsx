"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CreditCard, Receipt, WarningCircle } from "@phosphor-icons/react";
import { PriceTag, Skeleton, TableSkeleton } from "@nairacloud/ui";
import { api } from "@/lib/api";
import { PageHeader, PrimaryButton, SecondaryButton } from "@/components/dashboard";

type Subscription = {
  id: string;
  status: string;
  nextBillingDate: string;
  plan: { name: string; priceNgn: number };
  instance: { id: string; hostname: string; status: string };
};

type Invoice = {
  id: string;
  number: string;
  amountNgn: number;
  status: string;
  dueDate: string;
};

type PaymentMethod = {
  id: string;
  last4: string;
  cardType: string;
  isDefault: boolean;
};

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" });
}

function activeStatus(status: string): boolean {
  return ["ACTIVE", "GRACE", "SUSPENDED"].includes(status);
}

function statusLabel(status: string): string {
  switch (status) {
    case "ACTIVE":
      return "Active";
    case "GRACE":
      return "Payment needed";
    case "SUSPENDED":
      return "Suspended";
    case "CANCELLED":
      return "Cancelled";
    default:
      return status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();
  }
}

function statusClass(status: string): string {
  if (status === "ACTIVE") return "text-success";
  if (status === "GRACE") return "text-warning";
  if (status === "SUSPENDED") return "text-danger";
  return "text-text-muted";
}

export default function BillingOverviewPage() {
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [cards, setCards] = useState<PaymentMethod[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    const [subsResult, invoicesResult, cardsResult] = await Promise.allSettled([
      api().get("/v1/billing/subscriptions") as Promise<Subscription[]>,
      api().get("/v1/billing/invoices?page=1&limit=5") as Promise<{ items: Invoice[] }>,
      api().get("/v1/billing/payment-methods") as Promise<PaymentMethod[]>,
    ]);

    if (subsResult.status === "fulfilled") setSubs(subsResult.value ?? []);
    if (invoicesResult.status === "fulfilled") setInvoices(invoicesResult.value?.items ?? []);
    if (cardsResult.status === "fulfilled") setCards(cardsResult.value ?? []);

    if ([subsResult, invoicesResult, cardsResult].every((r) => r.status === "rejected")) {
      setError("We couldn't load your billing details. Check your connection and try again.");
    }
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const billable = subs.filter((s) => activeStatus(s.status) && s.status !== "SUSPENDED");
  const monthlyTotal = billable.reduce((sum, s) => sum + (s.plan?.priceNgn ?? 0), 0);
  const nextBilling = billable
    .map((s) => s.nextBillingDate)
    .filter(Boolean)
    .sort((a, b) => new Date(a).getTime() - new Date(b).getTime())[0];
  const needsAttention = subs.filter((s) => s.status === "GRACE" || s.status === "SUSPENDED");

  return (
    <div className="space-y-7">
      <PageHeader
        title="Billing"
        description="What you pay, when it is due, and the card behind it."
        actions={
          <Link
            href="/dashboard/instances"
            className="press inline-flex h-10 items-center justify-center gap-2 rounded-md border border-border-secondary bg-transparent px-3.5 text-[13px] font-medium text-text-secondary transition-colors hover:border-border-hover hover:bg-surface hover:text-text"
          >
            Manage instances
          </Link>
        }
      />

      {error ? (
        <div className="rounded-lg border border-danger/30 bg-danger/5 p-4">
          <div className="flex items-start gap-3">
            <WarningCircle size={18} weight="fill" className="mt-0.5 shrink-0 text-danger" />
            <div className="min-w-0 flex-1">
              <p className="text-sm text-text">{error}</p>
              <SecondaryButton className="mt-4 h-9" onClick={() => void load()}>
                Try again
              </SecondaryButton>
            </div>
          </div>
        </div>
      ) : null}

      {needsAttention.map((s) => (
        <div key={s.id} className="rounded-lg border border-warning/30 bg-warning/5 p-4">
          <div className="flex items-start gap-3">
            <WarningCircle size={18} weight="fill" className="mt-0.5 shrink-0 text-warning" />
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-medium text-text">{s.instance.hostname} needs a payment update</p>
              <p className="mt-1 text-text-muted">
                {s.status === "SUSPENDED"
                  ? "This instance is paused until the subscription is paid."
                  : "The last payment failed. Update your card before the grace period ends to keep the instance running."}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <PrimaryButton className="h-9" onClick={() => window.location.assign("/dashboard/billing/payment-methods")}>
                  Update payment method
                </PrimaryButton>
                <Link href="/dashboard/support" className="text-xs font-medium text-text-muted transition-colors hover:text-text">
                  Contact support
                </Link>
              </div>
            </div>
          </div>
        </div>
      ))}

      <section aria-label="Billing summary" className="grid grid-cols-1 divide-y divide-border-subtle rounded-lg border border-border-subtle bg-card sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="p-5">
          <p className="text-xs font-medium text-text-muted">Monthly total</p>
          <p className="mt-2 font-mono text-[22px] font-medium leading-none text-text tabular-nums">
            {loading ? <Skeleton className="h-6 w-24" /> : <PriceTag amount={monthlyTotal} />}
          </p>
          <p className="mt-2 text-xs text-text-muted">
            {loading ? " " : `${billable.length} active subscription${billable.length === 1 ? "" : "s"}`}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-text-muted">Next payment</p>
          <p className="mt-2 font-mono text-[22px] font-medium leading-none text-text tabular-nums">
            {loading ? <Skeleton className="h-6 w-24" /> : nextBilling ? formatDate(nextBilling) : "None scheduled"}
          </p>
          <p className="mt-2 text-xs text-text-muted">{nextBilling ? "Charged automatically to your saved card." : "No upcoming charge."}</p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-text-muted">Saved cards</p>
          <p className="mt-2 font-mono text-[22px] font-medium leading-none text-text tabular-nums">
            {loading ? <Skeleton className="h-6 w-10" /> : cards.length}
          </p>
          <Link href="/dashboard/billing/payment-methods" className="mt-2 inline-block text-xs font-medium text-accent transition-colors hover:text-accent-hover">
            Manage payment methods
          </Link>
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-2">
        <Link href="/dashboard/billing/payment-methods" className="group flex items-center gap-3 rounded-lg border border-border-subtle bg-card p-4 transition-colors hover:border-border-hover hover:bg-surface/50">
          <CreditCard size={18} className="shrink-0 text-text-muted" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-text">Payment methods</span>
            <span className="mt-0.5 block text-xs text-text-muted">Add or replace the card used for renewals.</span>
          </span>
          <ArrowRight size={15} className="shrink-0 text-text-muted transition-transform group-hover:translate-x-0.5" />
        </Link>
        <Link href="/dashboard/billing/invoices" className="group flex items-center gap-3 rounded-lg border border-border-subtle bg-card p-4 transition-colors hover:border-border-hover hover:bg-surface/50">
          <Receipt size={18} className="shrink-0 text-text-muted" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-text">Invoices</span>
            <span className="mt-0.5 block text-xs text-text-muted">Download a record of every charge.</span>
          </span>
          <ArrowRight size={15} className="shrink-0 text-text-muted transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>

      <section>
        <div className="mb-3 flex items-end justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-text">Subscriptions</h2>
            <p className="mt-0.5 text-xs text-text-muted">One per running instance.</p>
          </div>
          <Link href="/dashboard/billing/subscriptions" className="text-xs font-medium text-text-muted transition-colors hover:text-text">
            View all
          </Link>
        </div>
        {loading ? (
          <TableSkeleton rows={3} columns={4} />
        ) : subs.length === 0 ? (
          <div className="rounded-lg border border-border-subtle bg-card p-5 text-sm text-text-muted">
            No subscriptions yet. Create an instance to start one.
          </div>
        ) : (
          <div className="overflow-hidden rounded-lg border border-border-subtle">
            <table className="w-full table-fixed border-collapse text-left">
              <caption className="sr-only">Your subscriptions</caption>
              <thead className="bg-surface/50">
                <tr className="border-b border-border-subtle text-xs text-text-muted">
                  <th scope="col" className="px-4 py-2.5 font-medium">Instance</th>
                  <th scope="col" className="hidden px-4 py-2.5 font-medium sm:table-cell">Status</th>
                  <th scope="col" className="hidden px-4 py-2.5 font-medium md:table-cell">Next billing</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Monthly</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-faint">
                {subs.slice(0, 5).map((s) => (
                  <tr key={s.id} className="transition-colors hover:bg-surface/40">
                    <td className="min-w-0 px-4 py-3">
                      <Link href={`/dashboard/instances/${s.instance.id}`} className="block min-w-0">
                        <span className="block truncate font-mono text-[13px] font-medium text-text hover:text-accent">{s.instance.hostname}</span>
                        <span className="mt-0.5 block truncate text-[11px] text-text-muted">{s.plan?.name ?? "Plan"}</span>
                      </Link>
                    </td>
                    <td className="hidden px-4 py-3 sm:table-cell">
                      <span className={`text-xs font-medium ${statusClass(s.status)}`}>{statusLabel(s.status)}</span>
                    </td>
                    <td className="hidden px-4 py-3 text-xs text-text-muted md:table-cell">{formatDate(s.nextBillingDate)}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-text">
                      <PriceTag amount={s.plan?.priceNgn ?? 0} />
                      <span className="text-text-muted">/mo</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {!loading && invoices.length > 0 ? (
        <section>
          <div className="mb-3 flex items-end justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-text">Recent invoices</h2>
              <p className="mt-0.5 text-xs text-text-muted">The five most recent charges.</p>
            </div>
            <Link href="/dashboard/billing/invoices" className="text-xs font-medium text-text-muted transition-colors hover:text-text">
              View all
            </Link>
          </div>
          <div className="overflow-hidden rounded-lg border border-border-subtle">
            <table className="w-full table-fixed border-collapse text-left">
              <caption className="sr-only">Recent invoices</caption>
              <thead className="bg-surface/50">
                <tr className="border-b border-border-subtle text-xs text-text-muted">
                  <th scope="col" className="px-4 py-2.5 font-medium">Invoice</th>
                  <th scope="col" className="hidden px-4 py-2.5 font-medium sm:table-cell">Date</th>
                  <th scope="col" className="hidden px-4 py-2.5 font-medium md:table-cell">Status</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-faint">
                {invoices.map((inv) => (
                  <tr key={inv.id} className="transition-colors hover:bg-surface/40">
                    <td className="min-w-0 truncate px-4 py-3 font-mono text-xs text-text">{inv.number}</td>
                    <td className="hidden px-4 py-3 text-xs text-text-muted sm:table-cell">{formatDate(inv.dueDate)}</td>
                    <td className="hidden px-4 py-3 text-xs text-text-muted md:table-cell">{statusLabel(inv.status)}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-text">
                      <PriceTag amount={inv.amountNgn} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
