"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { PageHead, Pill, Meter, RTable } from "@/components/ui";
import { nodeById, instancesOnNode, formatDateTime, formatDay, type MockInstanceStatus } from "@/lib/mock";

const STATUS_TONE: Record<MockInstanceStatus, "accent" | "warn" | "danger" | "info" | "muted"> = {
  Running: "accent",
  Stopped: "muted",
  Error: "danger",
  Suspended: "warn",
  Creating: "info",
};

export default function NodeDetailPage() {
  const params = useParams<{ id: string }>();
  const node = nodeById(params.id);
  const onNode = node ? instancesOnNode(node.id) : [];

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
        sub={`${node.ip} · ${node.kernel} · agent ${node.agentVersion} · uptime ${node.uptimeDays}d · heartbeat ${formatDateTime(node.lastHeartbeat)}`}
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

      <section aria-label="Logs tail" className="rounded-md border border-border bg-surface">
        <div className="flex items-center justify-between px-5 pt-5">
          <h2 className="font-semibold">Logs tail</h2>
          <span className="font-mono text-[11px] uppercase tracking-wide text-text-muted">systemd · agent</span>
        </div>
        <pre className="mt-4 overflow-x-auto border-t border-border p-5 font-mono text-xs leading-relaxed text-text-muted">
{`${formatDateTime("2026-09-12T08:58:40.000Z")} node-agent[912]: heartbeat ok (mem.used=88%, cpu=12%)
${formatDateTime("2026-09-12T08:53:10.000Z")} node-agent[912]: libvirt domain start gridlock-worker (id=32)
${formatDateTime("2026-09-12T08:40:02.000Z")} node-agent[912]: memory pressure: tenant inst_f1 6 sample avg above soft limit
${formatDateTime("2026-09-12T08:30:55.000Z")} node-agent[912]: alert.fire level=high metric=memory pressure cgroup=/inst_f1
${formatDateTime("2026-09-12T08:12:33.000Z")} kworker: cgroup mem cgroup=/inst_f1 usage=3.1GiB limit=3.5GiB
${formatDateTime("2026-09-12T07:55:01.000Z")} node-agent[912]: squashfs mount /snap/nextcloud ok
${formatDateTime("2026-09-12T06:20:14.000Z")} node-agent[912]: dnsmasq lease 102.89.13.60 -> fa:2b:9d:11:e4:60`}
        </pre>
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
            { v: <span className="text-sm text-text-muted">{formatDay(i.createdAt)}</span> },
          ])}
        />
      </section>
    </div>
  );
}