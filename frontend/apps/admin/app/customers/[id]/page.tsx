"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { formatNaira } from "@nairacloud/ui";
import { PageHead, Pill, RTable } from "@/components/ui";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { api } from "@/lib/api";

type Customer = { id: string; name: string; email: string; status: string; joinedAt: string; lastLoginAt: string; instanceCount: number; mrrNgn: number; openTickets: number };
type Instance = { id: string; hostname: string; ownerId: string; plan: string; status: string; ip: string; nodeId: string; os: string; createdAt: string; usage: { cpu: number; ram: number; disk: number } };
type Payment = { id: string; reference: string; customerId: string; amount: number; status: string; channel: string; webhookAt: string };
type Subscription = { id: string; customerId: string; hostname: string; plan: string; status: string; priceNgn: number; startedAt: string; nextBillingAt: string };
type Ticket = { id: string; customerId: string; subject: string; status: string; updatedAt: string };

const STATUS_TONE: Record<string, "accent" | "warn" | "danger"> = {
  active: "accent",
  past_due: "warn",
  suspended: "danger",
};

const PAY_TONE: Record<string, "accent" | "warn" | "danger" | "muted"> = { Success: "accent", Failed: "danger", Pending: "warn" };

function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" });
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleDateString("en-NG", { month: "short", day: "numeric" }) + " · " + new Date(iso).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" });
}

export default function CustomerDetailPage() {
  const params = useParams<{ id: string }>();
  const [c, setC] = useState<Customer | null>(null);
  const [instances, setInstances] = useState<Instance[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [myTickets, setTickets] = useState<Ticket[]>([]);
  const [suspend, setSuspend] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const cust = await api().get(`/v1/admin/customers/${params.id}`) as Customer & { instances: Instance[]; subscriptions: Subscription[]; payments: Payment[] };
        setC(cust ?? null);
        setInstances(cust?.instances ?? []);
        setSubscriptions(cust?.subscriptions ?? []);
        setPayments((cust?.payments ?? []).slice(0, 20));
        setTickets([]);
      } catch (err) {
        console.error("Failed to load customer", err);
      }
    };
    void load();
  }, [params.id]);

  if (!c) {
    return (
      <div className="space-y-4">
        <PageHead title="Customer not found" />
        <p className="text-sm text-text-muted">We could not find that customer. <Link href="/customers" className="text-accent hover:underline">Back to Customers.</Link></p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PageHead
        title={c.name}
        sub={`${c.email} · joined ${formatDay(c.joinedAt)} · last login ${formatDateTime(c.lastLoginAt)}`}
        actions={
          <div className="flex items-center gap-3">
            <Pill tone={STATUS_TONE[c.status] ?? "muted"}>{c.status.replace("_", " ")}</Pill>
            {c.status !== "suspended" && (
              <button type="button" onClick={() => setSuspend(true)} className="press rounded-sm border border-danger/50 px-4 py-2 text-sm font-semibold text-danger hover:border-danger">Suspend account</button>
            )}
          </div>
        }
      />

      <section aria-label="Overview" className="grid grid-cols-2 gap-6 lg:grid-cols-4 mb-10">
        <div className="rounded-xl border border-border bg-[linear-gradient(145deg,var(--surface)_0%,var(--bg)_100%)] p-6 shadow-sm transition-all hover:border-border-hover">
          <p className="text-sm font-medium text-text-muted mb-2">Instances</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-text">{instances.length}</p>
        </div>
        <div className="rounded-xl border border-border bg-[linear-gradient(145deg,var(--surface)_0%,var(--bg)_100%)] p-6 shadow-sm transition-all hover:border-border-hover">
          <p className="text-sm font-medium text-text-muted mb-2">MRR</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-text">{c.mrrNgn === 0 ? "₦0" : formatNaira(c.mrrNgn)}</p>
        </div>
        <div className="rounded-xl border border-border bg-[linear-gradient(145deg,var(--surface)_0%,var(--bg)_100%)] p-6 shadow-sm transition-all hover:border-border-hover">
          <p className="text-sm font-medium text-text-muted mb-2">Open tickets</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-text">{myTickets.filter((t) => t.status === "open").length}</p>
        </div>
        <div className="rounded-xl border border-border bg-[linear-gradient(145deg,var(--surface)_0%,var(--bg)_100%)] p-6 shadow-sm transition-all hover:border-border-hover">
          <p className="text-sm font-medium text-text-muted mb-2">Wallet Status</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-text">{subscriptions.filter((s) => s.status === "Active" || s.status === "Grace").length > 0 ? "ACTIVE" : "EMPTY"}</p>
        </div>
      </section>

      <div className="space-y-10">
        <section aria-label="Instances">
          <h2 className="mb-4 text-lg font-semibold text-text">Instances</h2>
          <RTable
            head={["Hostname", "Plan", "Node", "Status", "IP", "Created"]}
            rows={instances.map((i) => [
              { v: <Link href={`/instances/${i.id}`} className="font-mono text-sm font-bold text-text hover:text-accent transition-colors">{i.hostname}</Link> },
              { v: <span className="font-mono text-sm">{i.plan}</span> },
              { v: <span className="font-mono text-xs text-text-muted">{i.nodeId.toUpperCase()}</span> },
              { v: <Pill tone={i.status === "Running" ? "accent" : i.status === "Error" ? "danger" : i.status === "Suspended" ? "warn" : i.status === "Creating" ? "info" : "muted"}>{i.status.toLowerCase()}</Pill> },
              { v: <span className="font-mono text-xs">{i.ip}</span> },
              { v: <span className="text-xs text-text-muted">{formatDay(i.createdAt)}</span> },
            ])}
          />
        </section>

        <section aria-label="Payments">
          <h2 className="mb-4 text-lg font-semibold text-text">Wallet Top-ups</h2>
          <RTable
            head={["Reference", "Amount", "Status", "Channel", "Webhook"]}
            rows={payments.map((p) => [
              { v: <span className="font-mono text-sm font-medium">{p.reference}</span> },
              { v: <span className="font-mono text-sm font-bold tabular-nums text-text">{p.amount === 0 ? "—" : formatNaira(p.amount)}</span> },
              { v: <Pill tone={PAY_TONE[p.status]}>{p.status}</Pill> },
              { v: <span className="text-sm text-text-muted">{p.channel}</span> },
              { v: <span className="text-xs text-text-muted">{formatDateTime(p.webhookAt)}</span> },
            ])}
          />
        </section>

        <section aria-label="Tickets">
          <h2 className="mb-4 text-lg font-semibold text-text">Support tickets</h2>
          <RTable
            head={["Subject", "Status", "Updated"]}
            rows={myTickets.map((t) => [
              { v: <span className="text-sm font-medium text-text">{t.subject}</span> },
              { v: <Pill tone={t.status === "open" ? "info" : "muted"}>{t.status}</Pill> },
              { v: <span className="text-xs text-text-muted">{formatDateTime(t.updatedAt)}</span> },
            ])}
          />
        </section>
      </div>

      <ConfirmDialog
        open={suspend}
        title={`Suspend ${c.name}?`}
        body="Stops all instances, blocks login, and freezes billing. Data is kept for 14 days after which it is deleted unless the account is reinstated."
        confirmLabel="Suspend account"
        onClose={() => setSuspend(false)}
        onConfirm={async () => {
          try {
            await api().post(`/v1/admin/customers/${c.id}/suspend`, {});
            toast.success(`Account suspended for ${c.name}`, { description: "All instances stopped. 14-day data window started." });
          } catch (err) {
            toast.error("Suspend failed");
          }
          setSuspend(false);
        }}
      />
    </div>
  );
}