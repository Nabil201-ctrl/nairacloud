"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { formatNaira } from "@nairacloud/ui";
import { PageHead, Pill, RTable, inputCls } from "@/components/ui";
import { api } from "@/lib/api";

type Customer = { id: string; name: string; email: string; status: string; joinedAt: string; lastLoginAt: string; instanceCount: number; mrrNgn: number; openTickets: number };
type Payment = { id: string; reference: string; customerId: string; amount: number; status: string; channel: string; webhookAt: string };

const PAY_TONE: Record<string, "accent" | "warn" | "danger"> = { Success: "accent", Failed: "danger", Pending: "warn" };

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleDateString("en-NG", { month: "short", day: "numeric" }) + " · " + new Date(iso).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" });
}

export default function PaymentsPage() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        const [pay, cust] = await Promise.all([
          api().get("/v1/admin/payments") as Promise<{ items: Payment[]; meta: { page: number; limit: number; total: number } }>,
          api().get("/v1/admin/customers") as Promise<{ items: Customer[]; meta: { page: number; limit: number; total: number } }>,
        ]);
        setPayments(pay.items ?? []);
        setCustomers(cust.items ?? []);
      } catch (err) {
        console.error("Failed to load payments", err);
      }
    };
    void load();
  }, []);

  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");

  const rows = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return payments.filter((p) => (status === "all" || p.status === status) && (!ql || p.reference.toLowerCase().includes(ql)));
  }, [payments, q, status]);

  const ownerName = (id: string) => customers.find((c) => c.id === id)?.name ?? id;

  return (
    <div className="space-y-6">
      <PageHead title="Payments" sub="Paystack checkouts and wallet recognition payments. Pending rows mean the webhook has not verified yet." />

      <section aria-label="Filters" className="grid gap-3 rounded-xl border border-border bg-[linear-gradient(145deg,var(--surface)_0%,var(--bg)_100%)] p-6 shadow-sm sm:grid-cols-2">
        <div>
          <span className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-text-muted">Search reference</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ps_…" className={inputCls} />
        </div>
        <div>
          <span className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-text-muted">Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>
            <option value="all">All</option>
            <option value="Success">Success</option>
            <option value="Failed">Failed</option>
            <option value="Pending">Pending</option>
          </select>
        </div>
      </section>

      <p className="font-mono text-xs font-semibold uppercase tracking-wider text-text-muted">
        {rows.length} PAYMENTS · {rows.filter((r) => r.status === "Pending").length} PENDING WEBHOOK VERIFICATION
      </p>

      <RTable
        head={["Reference", "Customer", "Amount", "Status", "Channel", "Webhook received", ""]}
        colSizes={["w-28"]}
        rows={rows.map((p) => [
          { v: <span className="font-mono text-sm font-bold text-text">{p.reference}</span> },
          { v: <Link href={`/customers/${p.customerId}`} className="text-sm font-semibold text-text hover:text-accent transition-colors">{ownerName(p.customerId)}</Link> },
          { v: <span className="font-mono text-sm font-bold tabular-nums text-text">{p.amount === 0 ? "—" : formatNaira(p.amount)}</span> },
          { v: <Pill tone={PAY_TONE[p.status]}>{p.status}</Pill> },
          { v: <span className="text-sm text-text-muted">{p.channel}</span> },
          { v: <span className="font-mono text-xs text-text-muted">{formatDateTime(p.webhookAt)}</span> },
          { v: (
            <button
              type="button"
              disabled={p.status === "Success"}
              onClick={async () => {
                try {
                  await api().post(`/v1/admin/payments/${p.reference}/retry-verification`, {});
                  toast.success(`Webhook re-verified for ${p.reference}`);
                  const updated = await api().get("/v1/admin/payments") as { items: Payment[]; meta: { page: number; limit: number; total: number } };
                  setPayments(updated.items ?? []);
                } catch (err) {
                  toast.error("Retry failed");
                }
              }}
              className="press rounded-md border border-border/60 bg-surface/30 px-3 py-1.5 text-xs font-semibold hover:border-border-hover hover:bg-surface disabled:opacity-40 transition-colors"
            >
              {p.status === "Pending" ? "Verify" : p.status === "Failed" ? "Retry" : "Verified"}
            </button>
          ) },
        ])}
      />
    </div>
  );
}