"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PageHead, Pill, Meter, RTable } from "@/components/ui";
import { api } from "@/lib/api";

function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" });
}

type Node = { id: string; name: string; status: string; region: string; ip: string; kernel: string; agentVersion: string; cpuPct: number; ramPct: number; diskPct: number; instanceCount: number; uptimeDays: number; lastHeartbeat: string };
type Instance = { id: string; hostname: string; ownerId: string; plan: string; status: string; ip: string; nodeId: string; os: string; createdAt: string; usage: { cpu: number; ram: number; disk: number } };

const STATUS_TONE: Record<string, "accent" | "warn" | "danger" | "info" | "muted"> = {
  Running: "accent",
  Stopped: "muted",
  Error: "danger",
  Suspended: "warn",
  Creating: "info",
};

export default function NodeDetailPage() {
  const params = useParams<{ id: string }>();
  const [node, setNode] = useState<Node | null>(null);
  const [onNode, setOnNode] = useState<Instance[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        const n = await api().get(`/v1/admin/nodes/${params.id}`) as Node;
        setNode(n ?? null);
        const insts = await api().get("/v1/admin/instances") as { items: Instance[]; meta: { page: number; limit: number; total: number } };
        setOnNode((insts.items ?? []).filter((i) => i.nodeId === params.id));
      } catch (err) {
        console.error("Failed to load node", err);
      }
    };
    void load();
  }, [params.id]);

  if (!node) {
    return (
      <div className="space-y-4">
        <PageHead title="Node not found" />
        <p className="text-sm text-text-muted">We could not find that node. <Link href="/nodes" className="text-accent hover:underline">Back to Nodes.</Link></p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PageHead
        title={node.name}
        sub={`${node.ip} · ${node.kernel} · agent ${node.agentVersion} · uptime ${node.uptimeDays}d · heartbeat ${node.lastHeartbeat}`}
        actions={<Pill tone={node.status === "ONLINE" ? "accent" : node.status === "DEGRADED" ? "warn" : node.status === "OFFLINE" ? "danger" : "muted"}>{node.status}</Pill>}
      />

      <section aria-label="Raw metrics" className="rounded-md border border-border bg-surface p-6">
        <h2 className="font-semibold">Raw metrics</h2>
        <div className="mt-4 max-w-md space-y-3">
          <Meter label="CPU" pct={node.cpuPct} />
          <Meter label="RAM" pct={node.ramPct} />
          <Meter label="Storage" pct={node.diskPct} />
        </div>
        <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
          {[
            ["Load", `${(node.cpuPct / 10).toFixed(1)}`],
            ["Memory used", `${node.ramPct}%`],
            ["Processes", "312"],
            ["Temp", "41°C"],
            ["Network in", "28 GB/mo"],
            ["Network out", "173 GB/mo"],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-text-muted">{k}</dt>
              <dd className="mt-0.5 font-mono tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-label="Instances on node">
        <h2 className="mb-3 font-semibold">Instances on node ({onNode.length})</h2>
        <RTable
          head={["Hostname", "Owner", "Plan", "Status", "IP", "Created"]}
          rows={onNode.map((i) => [
            { v: <Link href={`/instances/${i.id}`} className="font-mono text-sm hover:text-accent">{i.hostname}</Link> },
            { v: <span className="text-sm">{i.ownerId.replace("c_", "")}</span> },
            { v: <span className="font-mono text-sm">{i.plan}</span> },
            { v: <Pill tone={STATUS_TONE[i.status]}>{(i.status as string).toLowerCase()}</Pill> },
            { v: <span className="font-mono text-sm">{i.ip}</span> },
            { v: <span className="text-sm text-text-muted">{new Date(i.createdAt).toLocaleDateString("en-NG")}</span> },
          ])}
        />
      </section>
    </div>
  );
}