"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { formatNaira } from "@nairacloud/ui";
import { PageHead, Pill, Meter, btnGhost } from "@/components/ui";
import { instanceById, customerById, nodeById, setInstanceStatus, planById, formatDateTime, formatDay, type MockInstanceStatus } from "@/lib/mock";

const STATUS_TONE: Record<MockInstanceStatus, "accent" | "warn" | "danger" | "info" | "muted"> = {
  Running: "accent",
  Stopped: "muted",
  Error: "danger",
  Suspended: "warn",
  Creating: "info",
};

export default function InstanceDetailPage() {
  const params = useParams<{ id: string }>();
  const inst = instanceById(params.id);
  const [tab, setTab] = useState<"overview" | "logs">("overview");

  if (!inst) {
    return (
      <div className="space-y-4">
        <PageHead title="Instance not found" />
        <p className="text-sm text-text-muted">We could not find that instance. <Link href="/instances" className="text-accent hover:underline">Back to Instances.</Link></p>
      </div>
    );
  }

  const owner = customerById(inst.ownerId);
  const node = nodeById(inst.nodeId);
  const plan = planById?.(inst.plan.toLowerCase());

  return (
    <div className="space-y-6">
      <PageHead
        title={<span className="font-mono text-2xl">{inst.hostname}</span>}
        sub={`${inst.id} · created ${formatDay(inst.createdAt)}`}
        actions={<Pill tone={STATUS_TONE[inst.status]}>{(inst.status as string).toLowerCase()}</Pill>}
      />

      <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-surface p-4 text-sm">
        {owner && <Link href={`/customers/${owner.id}`} className="text-accent hover:underline">Owner · {owner.name}</Link>}
        {node && <Link href={`/nodes/${node.id}`} className="text-text-muted hover:text-text">Node · {node.name}</Link>}
        <span className="font-mono text-text-muted">{inst.ip}</span>
        <span className="text-text-muted">{inst.os}</span>
        <span className="font-mono text-text-muted">plan {inst.plan}</span>
        <div className="ml-auto flex gap-2">
          {inst.status !== "Running" && inst.status !== "Creating" && (
            <button type="button" onClick={() => { setInstanceStatus(inst.id, "Running"); toast.success(`${inst.hostname} started`); }} className={btnGhost}>Start</button>
          )}
          {inst.status === "Running" && (
            <button type="button" onClick={() => { setInstanceStatus(inst.id, "Stopped"); toast.success(`${inst.hostname} stopped`); }} className={btnGhost}>Stop</button>
          )}
          {inst.status !== "Suspended" && (
            <button type="button" onClick={() => { setInstanceStatus(inst.id, "Suspended"); toast.success(`${inst.hostname} suspended`); }} className="press rounded-sm border border-warning/50 px-4 py-2 text-sm font-semibold text-warning hover:border-warning">Suspend</button>
          )}
        </div>
      </div>

      <div role="tablist" aria-label="Instance tabs" className="flex gap-1 border-b border-border">
        {(["overview", "logs"] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`press px-4 py-2 text-sm capitalize ${tab === t ? "border-b-2 border-accent font-semibold text-text" : "text-text-muted hover:text-text"}`}>{t === "logs" ? "Logs (admin)" : "Overview"}</button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section aria-label="Usage" className="rounded-md border border-border bg-surface p-6">
            <h2 className="font-semibold">Live usage</h2>
            <div className="mt-4 max-w-sm space-y-3">
              <Meter label="CPU" pct={inst.usage.cpu} />
              <Meter label="RAM" pct={inst.usage.ram} />
              <Meter label="Disk" pct={inst.usage.disk} />
            </div>
          </section>
          <section aria-label="Details" className="rounded-md border border-border bg-surface p-6">
            <h2 className="font-semibold">Details</h2>
            <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
              {[
                ["Hostname", inst.hostname],
                ["Instance ID", inst.id],
                ["Plan", `${inst.plan}${plan && plan.priceNgn > 0 ? ` · ${formatNaira(plan.priceNgn)}/mo` : ""}`],
                ["Status", inst.status],
                ["Node", node?.name ?? inst.nodeId],
                ["Region", node?.region ?? "Nigeria"],
                ["IP address", inst.ip],
                ["OS image", inst.os],
                ["Created", formatDay(inst.createdAt)],
                ["Owner", owner?.email ?? inst.ownerId],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-text-muted">{k}</dt>
                  <dd className="mt-0.5 font-mono text-[13px]">{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      )}

      {tab === "logs" && (
        <section aria-label="Raw logs" className="rounded-md border border-border bg-surface">
          <div className="flex items-center justify-between px-5 pt-5">
            <h2 className="font-semibold">Provisioning + agent logs</h2>
            <span className="font-mono text-[11px] uppercase tracking-wide text-text-muted">{inst.id}</span>
          </div>
          <pre className="mt-4 overflow-x-auto border-t border-border p-5 font-mono text-xs leading-relaxed text-text-muted">
{`${formatDateTime("2026-09-11T23:08:00.000Z")} provision: start instance inst=${inst.id} hostname=${inst.hostname} os=ubuntu-24.04
${formatDateTime("2026-09-11T23:08:22.000Z")} node-agent: domain define ${inst.hostname} (libvirt) node=${node?.id}
${formatDateTime("2026-09-11T23:09:04.000Z")} node-agent: disk create 40G on /dev/vg0 (thin)
${formatDateTime("2026-09-11T23:09:31.000Z")} node-agent: cloud-init seed injected (ssh_keys, hostname)
${formatDateTime("2026-09-11T23:10:12.000Z")} node-agent: domain start ok nics=1 ip=${inst.ip}
${formatDateTime("2026-09-11T23:11:47.000Z")} probe: ping ok latency=1.8ms
${formatDateTime("2026-09-11T23:12:00.000Z")} provision: complete status=${inst.status}`}
          </pre>
        </section>
      )}
    </div>
  );
}