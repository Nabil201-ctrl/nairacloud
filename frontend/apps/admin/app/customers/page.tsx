"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { formatNaira } from "@nairacloud/ui";
import { PageHead, Pill, RTable, inputCls } from "@/components/ui";
import { api } from "@/lib/api";

type Customer = { id: string; name: string; email: string; status: string; joinedAt: string; lastLoginAt: string; instanceCount: number; mrrNgn: number; openTickets: number };

const STATUS_TONE: Record<string, "accent" | "warn" | "danger"> = {
  active: "accent",
  past_due: "warn",
  suspended: "danger",
};

function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" });
}

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        const data = await api().get("/v1/admin/customers") as { items: Customer[]; meta: { page: number; limit: number; total: number } };
        setCustomers(data.items ?? []);
      } catch (err) {
        console.error("Failed to load customers", err);
      }
    };
    void load();
  }, []);

  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");

  const rows = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return customers.filter((c) => (status === "all" || c.status === status) && (!ql || c.name.toLowerCase().includes(ql) || c.email.toLowerCase().includes(ql)));
  }, [customers, q, status]);

  return (
    <div className="space-y-6">
      <PageHead title="Customers" sub="Everyone with an account. Wallet balances and active instances." />

      <section aria-label="Filters" className="grid gap-3 rounded-xl border border-border bg-[linear-gradient(145deg,var(--surface)_0%,var(--bg)_100%)] p-6 shadow-sm sm:grid-cols-2">
        <div>
          <span className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-text-muted">Search</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="name or email…" className={inputCls} />
        </div>
        <div>
          <span className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-text-muted">Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>
            <option value="all">All</option>
            <option value="active">Active</option>
            <option value="past_due">Past due</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>
      </section>

      <p className="font-mono text-xs font-semibold text-text-muted">{rows.length} OF {customers.length} CUSTOMERS</p>

      <RTable
        head={["Name", "Email", "Status", "Instances", "MRR", "Tickets", "Joined", ""]}
        rows={rows.map((c) => [
          { v: <Link href={`/customers/${c.id}`} className="font-semibold hover:text-accent transition-colors">{c.name}</Link> },
          { v: <span className="text-sm text-text-muted">{c.email}</span> },
          { v: <Pill tone={STATUS_TONE[c.status] ?? "muted"}>{c.status.replace("_", " ")}</Pill> },
          { v: <span className="font-mono text-sm font-medium">{c.instanceCount}</span> },
          { v: <span className="font-mono text-sm font-medium tabular-nums">{c.mrrNgn === 0 ? "—" : formatNaira(c.mrrNgn)}</span> },
          { v: <span className="font-mono text-sm font-medium">{c.openTickets}</span> },
          { v: <span className="font-mono text-xs text-text-muted">{formatDay(c.joinedAt)}</span> },
          { v: <Link href={`/customers/${c.id}`} className="press rounded-md border border-border/60 bg-surface/30 px-3 py-1 text-xs font-semibold hover:border-border-hover hover:bg-surface transition-colors">View profile &rarr;</Link> },
        ])}
      />
    </div>
  );
}