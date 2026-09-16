"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHead, Pill, RTable, inputCls } from "@/components/ui";
import { Modal } from "@/components/modal";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { api } from "@/lib/api";

type Customer = { id: string; name: string; email: string; status: string; joinedAt: string; lastLoginAt: string; instanceCount: number; mrrNgn: number; openTickets: number };
type Instance = { id: string; hostname: string; ownerId: string; plan: string; status: string; ip: string; nodeId: string; os: string; createdAt: string; usage: { cpu: number; ram: number; disk: number } };

const STATUS_TONE: Record<string, "accent" | "warn" | "danger" | "info" | "muted"> = {
  Running: "accent",
  Stopped: "muted",
  Error: "danger",
  Suspended: "warn",
  Creating: "info",
};

const STATUS_FILTERS = ["RUNNING", "STOPPED", "ERROR", "SUSPENDED", "CREATING", "Running", "Stopped", "Error", "Suspended", "Creating"];

export default function InstancesPage() {
  const [instances, setInstances] = useState<Instance[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);

  const reload = async () => {
    const [insts, custs] = await Promise.all([
      api().get("/v1/admin/instances") as Promise<{ items: Instance[]; meta: { page: number; limit: number; total: number } }>,
      api().get("/v1/admin/customers") as Promise<{ items: Customer[]; meta: { page: number; limit: number; total: number } }>,
    ]);
    setInstances(insts.items ?? []);
    setCustomers(custs.items ?? []);
  };

  useEffect(() => {
    void reload().catch((err) => console.error("Failed to load instances", err));
  }, []);

  const [q, setQ] = useState("");
  const [node, setNode] = useState("all");
  const [status, setStatus] = useState("all");
  const [plan, setPlan] = useState("all");
  const [target, setTarget] = useState<Instance | null>(null);
  const [move, setMove] = useState<Instance | null>(null);
  const [del, setDel] = useState<Instance | null>(null);

  const nodes = useMemo(
    () => Array.from(new Set(instances.map((i) => i.nodeId).filter(Boolean))).sort(),
    [instances],
  );
  const plans = useMemo(
    () => Array.from(new Set(instances.map((i) => i.plan).filter(Boolean))).sort(),
    [instances],
  );
  const statuses = useMemo(() => {
    const fromData = Array.from(new Set(instances.map((i) => i.status).filter(Boolean)));
    return fromData.length ? fromData.sort() : STATUS_FILTERS;
  }, [instances]);

  const rows = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return instances.filter((i) => {
      const owner = customers.find((c) => c.id === i.ownerId)?.name.toLowerCase() ?? "";
      if (node !== "all" && i.nodeId !== node) return false;
      if (status !== "all" && i.status !== status) return false;
      if (plan !== "all" && i.plan !== plan) return false;
      if (ql && !(i.hostname.toLowerCase().includes(ql) || owner.includes(ql))) return false;
      return true;
    });
  }, [instances, customers, q, node, status, plan]);

  const ownerName = (id: string) => customers.find((c) => c.id === id)?.name ?? id;

  const isSuspended = (s: string) => s.toUpperCase() === "SUSPENDED";
  const isRunning = (s: string) => s.toUpperCase() === "RUNNING";

  const resumeInstance = async (i: Instance) => {
    try {
      await api().post(`/v1/admin/instances/${i.id}/resume`, {});
      toast.success(`${i.hostname} resumed`);
      await reload();
    } catch {
      toast.error("Resume failed");
    }
  };

  const restartInstance = async (i: Instance) => {
    try {
      await api().post(`/v1/instances/${i.id}/action`, { action: "REBOOT" });
      toast.success(`${i.hostname} restart requested`);
      await reload();
    } catch {
      toast.error("Restart failed");
    }
  };

  const rebuildInstance = async (i: Instance) => {
    try {
      await api().post(`/v1/instances/${i.id}/action`, { action: "REBUILD" });
      toast.success(`${i.hostname} rebuild started`);
      await reload();
    } catch {
      toast.error("Rebuild failed");
    }
  };

  return (
    <div className="space-y-6">
      <PageHead title="Instances" sub="Every instance across every customer. Filter by node, status, plan, or owner." />

      <section aria-label="Filters" className="grid gap-3 rounded-xl border border-border bg-[linear-gradient(145deg,var(--surface)_0%,var(--bg)_100%)] p-6 shadow-sm sm:grid-cols-2 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-text-muted">Search</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="hostname or owner…" className={inputCls} />
        </div>
        <div>
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-text-muted">Node</span>
          <select value={node} onChange={(e) => setNode(e.target.value)} className={inputCls}>
            <option value="all">All</option>
            {nodes.map((n) => <option key={n} value={n}>{n.toUpperCase()}</option>)}
          </select>
        </div>
        <div>
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-text-muted">Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>
            <option value="all">All</option>
            {statuses.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-text-muted">Plan</span>
          <select value={plan} onChange={(e) => setPlan(e.target.value)} className={inputCls}>
            <option value="all">All</option>
            {plans.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
      </section>

      <p className="font-mono text-xs text-text-muted">{rows.length} of {instances.length} instances</p>

      <RTable
        head={["Hostname", "Owner", "Plan", "Node", "Status", "IP", "Created", "Actions"]}
        rows={rows.map((i) => [
          { v: <Link href={`/instances/${i.id}`} className="font-mono text-sm hover:text-accent">{i.hostname}</Link> },
          { v: <span className="block text-sm">{ownerName(i.ownerId)}</span> },
          { v: <span className="font-mono text-sm">{i.plan}</span> },
          { v: <span className="font-mono text-xs text-text-muted">{i.nodeId.toUpperCase()}</span> },
          { v: <Pill tone={STATUS_TONE[i.status]}>{(i.status as string).toLowerCase()}</Pill> },
          { v: <span className="font-mono text-xs">{i.ip}</span> },
          { v: <span className="text-xs text-text-muted">{new Date(i.createdAt).toLocaleDateString("en-NG")}</span> },
          { v: (
            <div className="flex flex-wrap gap-1.5">
              <Link href={`/instances/${i.id}`} className="press rounded-sm border border-border px-2 py-1 text-xs hover:border-border-hover">View</Link>
              {isSuspended(i.status) ? (
                <button type="button" onClick={() => void resumeInstance(i)} className="press rounded-sm border border-border px-2 py-1 text-xs hover:border-border-hover">Resume</button>
              ) : (
                <button type="button" onClick={() => setTarget(i)} className="press rounded-sm border border-warning/50 px-2 py-1 text-xs text-warning hover:border-warning">Suspend</button>
              )}
              <button type="button" onClick={() => void restartInstance(i)} className="press rounded-sm border border-border px-2 py-1 text-xs hover:border-border-hover">{isRunning(i.status) ? "Restart" : "Start"}</button>
              <button type="button" onClick={() => void rebuildInstance(i)} className="press rounded-sm border border-border px-2 py-1 text-xs hover:border-border-hover">Rebuild</button>
              <button type="button" onClick={() => setMove(i)} className="press rounded-sm border border-border px-2 py-1 text-xs hover:border-border-hover">Move</button>
              <button type="button" onClick={() => setDel(i)} className="press rounded-sm border border-danger/50 px-2 py-1 text-xs text-danger hover:border-danger">Delete</button>
            </div>
          ) },
        ])}
      />

      <ConfirmDialog
        open={target !== null}
        title={`Suspend ${target?.hostname ?? ""}`}
        body="The instance keeps its data and IP but stops serving. Billing continues. Good for violations and unpaid grace windows."
        confirmLabel="Suspend instance"
        onClose={() => setTarget(null)}
        onConfirm={async () => {
          if (target) {
            try {
              await api().post(`/v1/admin/instances/${target.id}/suspend`, {});
              toast.success(`${target.hostname} suspended`);
              const insts = await api().get("/v1/admin/instances") as { items: Instance[]; meta: { page: number; limit: number; total: number } };
              setInstances(insts.items ?? []);
            } catch (err) {
              toast.error("Suspend failed");
            }
          }
          setTarget(null);
        }}
      />

      <ConfirmDialog
        open={del !== null}
        title={`Delete ${del?.hostname ?? ""}`}
        body="Deletes the instance and its disk permanently. The audit log keeps a record of who deleted it."
        confirmLabel="Delete instance"
        requireText={del?.hostname ?? ""}
        onClose={() => setDel(null)}
        onConfirm={async () => {
          if (del) {
            try {
              await api().del(`/v1/admin/instances/${del.id}`);
              toast.success(`${del.hostname} deleted`);
              const insts = await api().get("/v1/admin/instances") as { items: Instance[]; meta: { page: number; limit: number; total: number } };
              setInstances(insts.items ?? []);
            } catch (err) {
              toast.error("Delete failed");
            }
          }
          setDel(null);
        }}
      />

      <Modal
        open={move !== null}
        title={`Move ${move?.hostname ?? ""}`}
        onClose={() => setMove(null)}
        footer={
          <>
            <button type="button" onClick={() => setMove(null)} className="press rounded-sm border border-border px-4 py-2 text-sm hover:border-border-hover">Cancel</button>
            <button type="button" onClick={async () => {
              if (move) {
                const targetNode = nodes.find((n) => n !== move.nodeId) ?? nodes[0];
                if (!targetNode) {
                  toast.error("No other node available");
                  setMove(null);
                  return;
                }
                try {
                  await api().post(`/v1/admin/instances/${move.id}/move`, { targetNodeId: targetNode });
                  toast.success(`${move.hostname} moved to ${targetNode.toUpperCase()}`);
                  await reload();
                } catch (err) {
                  toast.error("Move failed");
                }
              }
              setMove(null);
            }} className="press rounded-sm bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover">Move instance</button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-text-muted">Pick the target node. The instance is live-migrated; expect a few seconds of network blip.</p>
        <div className="grid gap-2">
          {nodes.map((n) => (
            <label key={n} className="flex cursor-pointer items-center justify-between gap-3 rounded-sm border border-border bg-bg px-4 py-3 text-sm hover:border-border-hover">
              <span className="font-mono">{n.toUpperCase()}</span>
              <span className="text-xs text-text-muted">{move?.nodeId === n ? "current node" : "target"}</span>
            </label>
          ))}
        </div>
      </Modal>
    </div>
  );
}