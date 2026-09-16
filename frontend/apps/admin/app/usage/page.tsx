"use client";

import { useEffect, useState } from "react";
import { PageHead, Meter } from "@/components/ui";
import { api } from "@/lib/api";

type Node = {
  id: string;
  name: string;
  status: string;
  totalCpu: number;
  totalRamMb: number;
  allocatedCpu: number;
  allocatedRamMb: number;
  allocatedStorageGb?: number;
  totalStorageGb?: number;
  lastHeartbeatMeta?: { cpuPct?: number; ramUsedMb?: number; instanceCount?: number } | null;
  instanceCount?: number;
  _count?: { instances?: number };
};

type ChartPoint = { label: string; cpuAlloc: number; ramAlloc: number; instances: number };

function capacityPct(nodes: Node[]): number | null {
  const total = nodes.reduce((a, n) => a + (n.totalRamMb ?? 0), 0);
  const allocated = nodes.reduce((a, n) => a + (n.allocatedRamMb ?? 0), 0);
  if (total <= 0) return null;
  return Math.round((allocated / total) * 100);
}

function nodeRamPct(n: Node): number | null {
  if (!n.totalRamMb || n.totalRamMb <= 0) return null;
  if (n.lastHeartbeatMeta?.ramUsedMb != null) {
    return Math.round((n.lastHeartbeatMeta.ramUsedMb / n.totalRamMb) * 100);
  }
  return Math.round(((n.allocatedRamMb ?? 0) / n.totalRamMb) * 100);
}

function nodeCpuPct(n: Node): number | null {
  if (n.lastHeartbeatMeta?.cpuPct != null) return Math.round(n.lastHeartbeatMeta.cpuPct);
  if (!n.totalCpu || n.totalCpu <= 0) return null;
  return Math.round(((n.allocatedCpu ?? 0) / n.totalCpu) * 100);
}

function normalizeSamples(samples: unknown): ChartPoint[] {
  if (!Array.isArray(samples) || samples.length === 0) return [];
  return samples.map((s, i) => {
    const row = s as Record<string, unknown>;
    const label =
      (typeof row.month === "string" && row.month) ||
      (typeof row.periodStart === "string" && new Date(row.periodStart).toLocaleDateString("en-NG", { month: "short", day: "numeric" })) ||
      (typeof row.label === "string" && row.label) ||
      `#${i + 1}`;
    const cpuAlloc = Number(row.cpuAlloc ?? row.avgCpuPct ?? row.cpuPct ?? 0);
    const ramAlloc = Number(row.ramAlloc ?? row.avgRamMb ?? row.ramPct ?? 0);
    const instances = Number(row.instances ?? row.samples ?? 0);
    return { label, cpuAlloc: Math.max(0, Math.min(100, Math.round(cpuAlloc))), ramAlloc, instances };
  });
}

export default function UsagePage() {
  const [nodes, setNodes] = useState<Node[]>([]);
  const [points, setPoints] = useState<ChartPoint[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        const [nodeData, usage] = await Promise.all([
          api().get("/v1/admin/nodes") as Promise<Node[]>,
          api().get("/v1/admin/usage/aggregate") as Promise<{ samples: unknown }>,
        ]);
        setNodes(nodeData ?? []);
        setPoints(normalizeSamples(usage?.samples));
      } catch (err) {
        console.error("Failed to load usage", err);
      }
    };
    void load();
  }, []);

  const capPct = capacityPct(nodes);
  const totalRam = nodes.reduce((a, n) => a + (n.totalRamMb ?? 0), 0);
  const memoryVals = nodes.map(nodeRamPct).filter((v): v is number => v != null);
  const memory = memoryVals.length ? memoryVals.reduce((a, v) => a + v, 0) / memoryVals.length : null;

  const Chart = ({ points: pts }: { points: ChartPoint[] }) => (
    <div className="mt-4">
      <div className="flex h-36 items-end gap-2">
        {pts.map((p) => (
          <div key={p.label} className="flex flex-1 flex-col items-center gap-1">
            <span className="font-mono text-[10px] text-text-muted">{p.cpuAlloc}%</span>
            <div className="w-full rounded-sm bg-border" style={{ height: `${Math.max(p.cpuAlloc, 2)}%` }}>
              <div className="h-full w-full rounded-sm bg-accent opacity-90" />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-2">
        {pts.map((p) => (
          <span key={p.label} className="flex-1 text-center font-mono text-[10px] text-text-muted">{p.label}</span>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-8">
      <PageHead title="Usage" sub="How much of the two nodes is sold. The reserve sits above 100% so provisioning never runs the box dry." />

      <section aria-label="Capacity" className="rounded-md border border-border bg-surface p-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="font-semibold">Capacity allocated vs total</h2>
          <p className="font-mono text-sm tabular-nums">{capPct == null ? "—" : `${capPct}% used`}</p>
        </div>
        {capPct == null ? (
          <p className="mt-4 text-sm text-text-muted">Capacity not reported.</p>
        ) : (
          <>
            <div aria-hidden className="mt-4 flex h-3 w-full overflow-hidden rounded-sm bg-border">
              <div className="h-full bg-warning" style={{ width: `${capPct}%` }} title="Allocated" />
              {nodes.map((n, i) => {
                const freeMb = Math.max(0, (n.totalRamMb ?? 0) - (n.allocatedRamMb ?? 0));
                const freePct = totalRam > 0 ? (freeMb / totalRam) * 100 : 0;
                return (
                  <div
                    key={n.id}
                    className="h-full border-r border-bg"
                    style={{ width: `${freePct}%`, background: i === 0 ? "var(--accent)" : "rgba(0,217,160,0.6)" }}
                    title={`${n.name} free headroom`}
                  />
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-text-muted">
              <span><span aria-hidden className="mr-1.5 inline-block h-2 w-2 rounded-sm bg-warning" />Allocated ({capPct}%)</span>
              {nodes.map((n, i) => (
                <span key={n.id}><span aria-hidden className={`mr-1.5 inline-block h-2 w-2 rounded-sm ${i === 0 ? "bg-accent" : "bg-accent/60"}`} />{n.name} free headroom</span>
              ))}
            </div>
          </>
        )}
        <p className="mt-4 text-sm text-text-muted">
          Combined RAM pressure is{" "}
          <span className="font-mono">{memory == null ? "—" : `${Math.round(memory)}%`}</span>
          {memory == null ? "." : memory >= 75 ? ". Watch memory headroom on hot nodes." : ". Comfortable for the current tenant mix."}
        </p>
      </section>

      <section aria-label="Usage trend" className="rounded-md border border-border bg-surface p-6">
        <h2 className="font-semibold">Usage aggregate</h2>
        <p className="mt-1 text-xs text-text-muted">From /v1/admin/usage/aggregate</p>
        {points.length === 0 ? (
          <p className="mt-4 text-sm text-text-muted">No usage samples to chart yet.</p>
        ) : (
          <Chart points={points} />
        )}
      </section>

      <section aria-label="Per-node" className="grid gap-4 lg:grid-cols-2">
        {nodes.map((n) => {
          const ram = nodeRamPct(n);
          const cpu = nodeCpuPct(n);
          const count = n.lastHeartbeatMeta?.instanceCount ?? n.instanceCount ?? n._count?.instances;
          return (
            <div key={n.id} className="rounded-md border border-border bg-surface p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-mono text-sm font-semibold">{n.name}</h2>
                <span className="font-mono text-xs text-text-muted">{count == null ? "—" : `${count} instances`}</span>
              </div>
              <div className="mt-4 space-y-3">
                {cpu != null ? <Meter label="CPU" pct={cpu} /> : <p className="text-sm text-text-muted">CPU — Not reported</p>}
                {ram != null ? <Meter label="RAM" pct={ram} /> : <p className="text-sm text-text-muted">RAM — Not reported</p>}
              </div>
              <p className="mt-3 font-mono text-xs text-text-muted">
                {n.allocatedRamMb ?? 0} / {n.totalRamMb ?? "—"} MB RAM · {n.allocatedCpu ?? 0} / {n.totalCpu ?? "—"} CPU
              </p>
            </div>
          );
        })}
      </section>
    </div>
  );
}
