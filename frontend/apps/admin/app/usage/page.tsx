"use client";

import { useEffect, useState } from "react";
import { PageHead } from "@/components/ui";
import { api } from "@/lib/api";

type Node = { id: string; name: string; status: string; region: string; ip: string; kernel: string; agentVersion: string; cpuPct: number; ramPct: number; diskPct: number; instanceCount: number; uptimeDays: number; lastHeartbeat: string };

export default function UsagePage() {
  const [nodes, setNodes] = useState<Node[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        const data = await api().get("/v1/admin/nodes") as Node[];
        setNodes(data ?? []);
      } catch (err) {
        console.error("Failed to load nodes", err);
      }
    };
    void load();
  }, []);

  const capPct = 0;
  const memory = nodes.reduce((a, n) => a + n.ramPct, 0) / Math.max(nodes.length, 1);

  const Chart = ({ points }: { points: { month: string; cpuAlloc: number; ramAlloc: number; instances: number }[] }) => (
    <div className="mt-4">
      <div className="flex h-36 items-end gap-2">
        {points.map((p, i) => (
          <div key={p.month} className="flex flex-1 flex-col items-center gap-1">
            <span className="font-mono text-[10px] text-text-muted">{p.cpuAlloc}%</span>
            <div className="w-full rounded-sm bg-border" style={{ height: `${p.cpuAlloc}%` }}>
              <div className="h-full w-full rounded-sm bg-accent opacity-90" style={{ height: "100%" }} />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-2">
        {points.map((p) => (
          <span key={p.month} className="flex-1 text-center font-mono text-[10px] text-text-muted">{p.month}</span>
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
          <p className="font-mono text-sm tabular-nums">{capPct}% used</p>
        </div>
        <div aria-hidden className="mt-4 flex h-3 w-full overflow-hidden rounded-sm bg-border">
          {nodes.map((n, i) => (
            <div key={n.id} className="h-full border-r border-bg" style={{ width: `${Math.min(100 - capPct, 100 / nodes.length)}%`, background: i === 0 ? "var(--accent)" : "rgba(0,217,160,0.6)" }} title={`${n.name} free headroom`} />
          ))}
          <div className="h-full bg-warning" style={{ width: `${capPct}%` }} />
        </div>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-text-muted">
          <span><span aria-hidden className="mr-1.5 inline-block h-2 w-2 rounded-sm bg-warning" />Allocated ({capPct}%)</span>
          {nodes.map((n, i) => (
            <span key={n.id}><span aria-hidden className={`mr-1.5 inline-block h-2 w-2 rounded-sm ${i === 0 ? "bg-accent" : "bg-accent/60"}`} />{n.name} free headroom</span>
          ))}
        </div>
        <p className="mt-4 text-sm text-text-muted">Combined RAM pressure is <span className="font-mono">{Math.round(memory)}%</span>. {memory >= 75 ? "node-02 is the hot box — watch the memory incident." : "Comfortable for the current tenant mix."}</p>
      </section>

      <section aria-label="Per-node trend" className="grid gap-4 lg:grid-cols-2">
        {nodes.map((n) => (
          <div key={n.id} className="rounded-md border border-border bg-surface p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-mono text-sm font-semibold">{n.name}</h2>
              <span className="font-mono text-xs text-text-muted">{n.instanceCount} instances</span>
            </div>
            <p className="mt-1 text-xs text-text-muted">Allocated vCPU % · Apr–Sep</p>
            <Chart points={[]} />
          </div>
        ))}
      </section>
    </div>
  );
}