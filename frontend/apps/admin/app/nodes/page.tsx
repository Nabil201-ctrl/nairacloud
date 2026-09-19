"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PageHead, Pill, Meter } from "@/components/ui";
import { Modal } from "@/components/modal";
import { OnboardModal } from "./onboard-modal";
import { api } from "@/lib/api";

type HeartbeatMeta = {
  cpuPct?: number;
  ramUsedMb?: number;
  diskUsedGb?: number;
  instanceCount?: number;
};

type Node = {
  id: string;
  name: string;
  status: string;
  region: string;
  hostname?: string | null;
  agentVersion?: string | null;
  totalCpu: number;
  totalRamMb: number;
  totalStorageGb: number;
  allocatedCpu: number;
  allocatedRamMb: number;
  allocatedStorageGb: number;
  lastHeartbeatAt?: string | null;
  lastHeartbeatMeta?: HeartbeatMeta | null;
  sellPlan?: { mode?: string; plan?: string; slices?: number; cpuPerSlice?: number; ramMbPerSlice?: number; storageGbPerSlice?: number } | null;
  _count?: { instances?: number };
};

const RESTART_BODY =
  "Restarts the node agent (not the host). Disconnects in-flight console sessions for a few seconds. Use when a node stops reporting metrics.";

function pctOrNull(used: number | undefined, total: number | undefined): number | null {
  if (used == null || total == null || total <= 0) return null;
  return Math.round((used / total) * 100);
}

function nodeMeters(n: Node) {
  const meta = n.lastHeartbeatMeta ?? {};
  return {
    cpu: meta.cpuPct != null ? Math.round(meta.cpuPct) : pctOrNull(n.allocatedCpu, n.totalCpu),
    ram: meta.ramUsedMb != null ? pctOrNull(meta.ramUsedMb, n.totalRamMb) : pctOrNull(n.allocatedRamMb, n.totalRamMb),
    disk: meta.diskUsedGb != null ? pctOrNull(meta.diskUsedGb, n.totalStorageGb) : pctOrNull(n.allocatedStorageGb, n.totalStorageGb),
    instances: meta.instanceCount ?? n._count?.instances,
    heartbeat: n.lastHeartbeatAt
      ? new Date(n.lastHeartbeatAt).toLocaleString("en-NG", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
      : "—",
  };
}

export default function NodesPage() {
  const [nodes, setNodes] = useState<Node[]>([]);
  const [pending, setPending] = useState(true);

  useEffect(() => {
    api().get("/v1/admin/nodes").then((data) => setNodes((data as Node[]) ?? [])).catch(() => undefined)
      .finally(() => setPending(false));
  }, []);

  const [aside, setAside] = useState<{ kind: "drain" | "maintenance" | "restart"; node: Node } | null>(null);
  const [onboardOpen, setOnboardOpen] = useState(false);

  const confirm = async () => {
    if (!aside) return;
    try {
      if (aside.kind === "drain") await api().post(`/v1/admin/nodes/${aside.node.id}/drain`, {});
      if (aside.kind === "maintenance") await api().post(`/v1/admin/nodes/${aside.node.id}/maintenance`, {});
      if (aside.kind === "restart") await api().post(`/v1/admin/nodes/${aside.node.id}/restart-agent`, {});
      toast.success(aside.kind === "restart" ? `Agent restart signal sent to ${aside.node.name}` : `${aside.node.name} → ${aside.kind === "drain" ? "draining" : "maintenance"}`);
      const updated = await api().get("/v1/admin/nodes") as Node[];
      setNodes(updated ?? []);
    } catch (err) {
      toast.error("Action failed");
    }
    setAside(null);
  };

  return (
    <div className="space-y-6">
      <PageHead title="Nodes" sub="Physical capacity. Two boxes, five instances oversubscribed onto each, both in Nigeria." actions={
        <button type="button" onClick={() => setOnboardOpen(true)} className="press rounded-sm bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover">Add node</button>
      } />

<div className="grid gap-4 lg:grid-cols-2">
        {pending ? (
          Array.from({ length: 4 }).map((_, i) => (
            <article key={`psk${i}`} className="rounded-xl border border-border bg-surface/30 p-6 shadow-sm animate-pulse">
              <div className="h-5 w-2/3 rounded bg-border/50" />
              <div className="mt-6 grid grid-cols-3 gap-4">
                {Array.from({ length: 3 }).map((_, j) => (
                  <div key={`pm${i}${j}`} className="h-14 rounded-lg bg-border/40" />
                ))}
              </div>
              <div className="mt-6 flex gap-2">
                <div className="h-6 w-20 rounded bg-border/40" />
                <div className="h-6 w-20 rounded bg-border/40" />
              </div>
            </article>
          ))
        ) : nodes.length === 0 ? (
          <div className="col-span-full rounded-xl border border-dashed border-border/50 bg-surface/30 py-14 text-center">
            <p className="font-mono text-sm font-semibold text-text">No nodes yet</p>
            <p className="mt-1 text-sm text-text-muted">Onboard your first VPS to start selling capacity.</p>
          </div>
        ) : (
          nodes.map((n) => {
            const m = nodeMeters(n);
            return (
              <article key={n.id} className="rounded-xl border border-border bg-[linear-gradient(145deg,var(--surface)_0%,var(--bg)_100%)] p-6 shadow-sm transition-all hover:border-border-hover hover:bg-surface/60">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/40 pb-4 mb-4">
                  <div>
                    <Link href={`/nodes/${n.id}`} className="hover:text-accent transition-colors">
                      <h2 className="font-mono text-xl font-bold">{n.name}</h2>
                    </Link>
                    <p className="mt-1 font-mono text-xs text-text-muted">{n.hostname ?? n.region} · agent {n.agentVersion ?? "—"}</p>
                  </div>
                  <Pill tone={n.status === "ONLINE" ? "accent" : n.status === "DEGRADED" ? "warn" : n.status === "OFFLINE" ? "danger" : "muted"}>{n.status}</Pill>
                </div>

                <div className="space-y-4">
                  {m.cpu != null ? <Meter label="CPU" pct={m.cpu} /> : <p className="text-sm text-text-muted">CPU — Not reported</p>}
                  {m.ram != null ? <Meter label="RAM" pct={m.ram} /> : <p className="text-sm text-text-muted">RAM — Not reported</p>}
                  {m.disk != null ? <Meter label="Storage" pct={m.disk} /> : <p className="text-sm text-text-muted">Storage — Not reported</p>}
                </div>

                <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-border/40 pt-4">
                  <p className="font-mono text-xs text-text-muted">
                    <strong className="text-text">{m.instances ?? "—"}</strong> instances · heartbeat {m.heartbeat}
                  </p>
                  {n.sellPlan ? (
                    <p className="font-mono text-xs text-text-muted">
                      Sell plan · <span className="text-accent">{n.sellPlan.mode ?? n.sellPlan.plan}</span>
                      {typeof n.sellPlan.slices === "number" && n.sellPlan.slices > 1 ? ` · ${n.sellPlan.slices} slices` : " · whole box"}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => setAside({ kind: "drain", node: n })} className="press rounded-md border border-border bg-surface/40 px-3 py-1.5 text-xs font-semibold uppercase tracking-wider hover:bg-surface hover:text-accent transition-colors" disabled={n.status === "DRAINING"}>Drain</button>
                    <button type="button" onClick={() => setAside({ kind: "maintenance", node: n })} className="press rounded-md border border-border bg-surface/40 px-3 py-1.5 text-xs font-semibold uppercase tracking-wider hover:bg-surface hover:text-warning transition-colors" disabled={n.status === "MAINTENANCE"}>Maintenance</button>
                    <button type="button" onClick={() => setAside({ kind: "restart", node: n })} className="press rounded-md border border-border bg-surface/40 px-3 py-1.5 text-xs font-semibold uppercase tracking-wider hover:bg-surface hover:text-info transition-colors" disabled={n.status === "OFFLINE"}>Restart Agent</button>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>

      <Modal
        open={aside !== null}
        title={aside ? `${aside.node.name} — ${aside?.kind === "restart" ? "Restart agent" : aside.kind === "drain" ? "Drain" : "Maintenance mode"}` : ""}
        onClose={() => setAside(null)}
        footer={
          <>
            <button type="button" onClick={() => setAside(null)} className="press rounded-sm border border-border px-4 py-2 text-sm hover:border-border-hover">Cancel</button>
            <button type="button" onClick={confirm} className="press rounded-sm bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover" autoFocus>Confirm</button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-text-muted">
          {aside?.kind === "restart" ? RESTART_BODY : aside?.kind === "drain"
            ? "Draining stops new instance placement on this node. Running instances stay up; automatic failover moves their console to the control plane. Re-open capacity by taking the node back to ONLINE."
            : "Maintenance mode blocks all new work on this node and shows maintenance on the public status page. Schedule-drain first so nothing is mid-provision."}
        </p>
        <p className="text-xs text-text-muted">
          <span className="font-mono">{aside?.kind}</span> on <span className="font-mono">{aside?.node.name}</span> is recorded in the audit log.
        </p>
      </Modal>

      <OnboardModal open={onboardOpen} onClose={() => setOnboardOpen(false)} onDone={async () => {
        setOnboardOpen(false);
        try {
          const updated = (await api().get("/v1/admin/nodes")) as Node[];
          setNodes(updated ?? []);
        } catch { /* keep list */ }
      }} />
    </div>
  );
}
