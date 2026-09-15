"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { formatNaira } from "@nairacloud/ui";
import { PageHead, Pill, RTable, inputCls } from "@/components/ui";
import { api } from "@/lib/api";

type Customer = { id: string; name: string; email: string; status: string; joinedAt: string; lastLoginAt: string; instanceCount: number; mrrNgn: number; openTickets: number };
type Subscription = { id: string; customerId: string; hostname: string; plan: string; status: string; priceNgn: number; startedAt: string; nextBillingAt: string };

const STATUS_TONE: Record<string, "accent" | "warn" | "danger" | "muted"> = {
  Active: "accent",
  Grace: "warn",
  Suspended: "danger",
  Cancelled: "muted",
};

function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" });
}

export default function SubscriptionsPage() {
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        const [subs, custs] = await Promise.all([
          api().get("/v1/admin/subscriptions") as Promise<Subscription[]>,
          api().get("/v1/admin/customers") as Promise<{ items: Customer[]; meta: { page: number; limit: number; total: number } }>,
        ]);
        setSubscriptions(subs ?? []);
        setCustomers(custs.items ?? []);
      } catch (err) {
        console.error("Failed to load subscriptions", err);
      }
    };
    void load();
  }, []);

  const [status, setStatus] = useState("all");

  const rows = useMemo(() => subscriptions.filter((s) => status === "all" || s.status === status), [subscriptions, status]);
  const ownerName = (id: string) => customers.find((c) => c.id === id)?.name ?? id;
  const totalMrr = rows.reduce((a, s) => a + s.priceNgn, 0);

  return (
    <div className="space-y-6">
      <PageHead title="Auto-Renews & Ledger" sub="Every active instance configured to deduct from wallet balances. Paused instances fail to renew." />

      <section aria-label="Filter" className="max-w-xs rounded-xl border border-border bg-[linear-gradient(145deg,var(--surface)_0%,var(--bg)_100%)] p-6 shadow-sm">
        <span className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-text-muted">Status</span>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>
          <option value="all">All</option>
          <option value="Active">Active</option>
          <option value="Grace">Grace (Retrying)</option>
          <option value="Suspended">Paused / Suspended</option>
          <option value="Cancelled">Cancelled</option>
        </select>
      </section>

      <p className="font-mono text-xs font-semibold uppercase tracking-wider text-text-muted">{rows.length} AUTO-RENEW RECORDS · PROJECTED MRR {formatNaira(totalMrr)}</p>

      <RTable
        head={["Hostname", "Customer", "Plan", "Status", "Amount", "Started", "Next Deduction"]}
        rows={rows.map((s) => [
          { v: <span className="font-mono text-sm font-bold text-text">{s.hostname}</span> },
          { v: <Link href={`/customers/${s.customerId}`} className="text-sm font-semibold text-text hover:text-accent transition-colors">{ownerName(s.customerId)}</Link> },
          { v: <span className="font-mono text-sm">{s.plan}</span> },
          { v: <Pill tone={STATUS_TONE[s.status] ?? "muted"}>{s.status.toUpperCase()}</Pill> },
          { v: <span className="font-mono text-sm font-bold tabular-nums text-text">{s.priceNgn === 0 ? "—" : formatNaira(s.priceNgn)}</span> },
          { v: <span className="font-mono text-xs text-text-muted">{formatDay(s.startedAt)}</span> },
          { v: <span className="font-mono text-xs text-text-muted">{s.nextBillingAt === "-" ? "—" : formatDay(s.nextBillingAt)}</span> },
        ])}
      />
    </div>
  );
}