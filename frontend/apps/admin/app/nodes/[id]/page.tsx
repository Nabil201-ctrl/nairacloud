"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PageHead, Pill, Meter, RTable } from "@/components/ui";
import { api } from "@/lib/api";

type HeartbeatMeta = {
  cpuPct?: number;
  ramUsedMb?: number;
  diskUsedGb?: number;
  networkMbps?: number;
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
  commandLog?: { at?: string; stage?: string; cmd: string; out: string; code: number }[] | null;
};

type Instance = { id: string; hostname: string; ownerId: string; plan: string; status: string; ip: string; nodeId: string; os: string; createdAt: string; usage: { cpu: number; ram: number; disk: number } };

const STATUS_TONE: Record<string, "accent" | "warn" | "danger" | "info" | "muted"> = {
  Running: "accent",
  Stopped: "muted",
  Error: "danger",
  Suspended: "warn",
  Creating: "info",
};

function pctOrNull(used: number | undefined, total: number | undefined): number | null {
  if (used == null || total == null || total <= 0) return null;
  return Math.round((used / total) * 100);
}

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

  const meta = node.lastHeartbeatMeta ?? {};
  const cpuPct = meta.cpuPct != null ? Math.round(meta.cpuPct) : pctOrNull(node.allocatedCpu, node.totalCpu);
  const ramPct = meta.ramUsedMb != null ? pctOrNull(meta.ramUsedMb, node.totalRamMb) : pctOrNull(node.allocatedRamMb, node.totalRamMb);
  const diskPct = meta.diskUsedGb != null ? pctOrNull(meta.diskUsedGb, node.totalStorageGb) : pctOrNull(node.allocatedStorageGb, node.totalStorageGb);
  const heartbeat = node.lastHeartbeatAt
    ? new Date(node.lastHeartbeatAt).toLocaleString("en-NG", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
    : "—";

  const extras: [string, string][] = [
    ["CPU allocated", `${node.allocatedCpu} / ${node.totalCpu}`],
    ["RAM allocated", `${node.allocatedRamMb} / ${node.totalRamMb} MB`],
    ["Storage allocated", `${node.allocatedStorageGb} / ${node.totalStorageGb} GB`],
  ];
  if (meta.ramUsedMb != null) extras.push(["Memory used", `${meta.ramUsedMb} MB`]);
  if (meta.diskUsedGb != null) extras.push(["Disk used", `${meta.diskUsedGb} GB`]);
  if (meta.networkMbps != null) extras.push(["Network", `${meta.networkMbps} Mbps`]);
  if (meta.instanceCount != null) extras.push(["Reported instances", String(meta.instanceCount)]);
  if (meta.cpuPct == null && meta.ramUsedMb == null && meta.diskUsedGb == null && meta.networkMbps == null) {
    extras.push(["Live hardware", "Not reported"]);
  }

  return (
    <div className="space-y-8">
      <PageHead
        title={node.name}
        sub={`${node.hostname ?? node.region} · agent ${node.agentVersion ?? "—"} · heartbeat ${heartbeat}`}
        actions={<Pill tone={node.status === "ONLINE" ? "accent" : node.status === "DEGRADED" ? "warn" : node.status === "OFFLINE" ? "danger" : "muted"}>{node.status}</Pill>}
      />

      <section aria-label="Raw metrics" className="rounded-md border border-border bg-surface p-6">
        <h2 className="font-semibold">Raw metrics</h2>
        <div className="mt-4 max-w-md space-y-3">
          {cpuPct != null ? <Meter label="CPU" pct={cpuPct} /> : (
            <p className="text-sm text-text-muted">CPU — Not reported</p>
          )}
          {ramPct != null ? <Meter label="RAM" pct={ramPct} /> : (
            <p className="text-sm text-text-muted">RAM — Not reported</p>
          )}
          {diskPct != null ? <Meter label="Storage" pct={diskPct} /> : (
            <p className="text-sm text-text-muted">Storage — Not reported</p>
          )}
        </div>
        <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
          {extras.map(([k, v]) => (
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

      {node.commandLog && node.commandLog.length > 0 && (
        <section aria-label="Command log" className="rounded-md border border-border bg-surface p-6">
          <h2 className="font-semibold">Command log</h2>
          <p className="mt-1 text-sm text-text-muted">
            Every command the control plane ran on this host during probe + onboarding, with exit codes.
          </p>
          <pre className="mt-4 max-h-[28rem] overflow-auto rounded-sm border border-border bg-surface/30 p-3 font-mono text-xs leading-relaxed text-text-muted">
            {node.commandLog.map((e, i) => (
              <div key={i}>
                <span className="text-accent">{e.stage ? `[${e.stage}] ` : ""}$ </span>
                <span className="text-text">{e.cmd}</span>
                <span className={e.code === 0 ? "text-text-muted" : "text-danger"}>{e.out || "(no output)"}</span>
                <span className="text-danger">{e.code !== 0 ? ` [exit ${e.code}]` : ""}</span>
              </div>
            ))}
          </pre>
        </section>
      )}
    </div>
  );
}
