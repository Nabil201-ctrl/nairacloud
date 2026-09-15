"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { formatNaira } from "@nairacloud/ui";
import { PageHead, Pill, Meter, btnGhost } from "@/components/ui";
import { api } from "@/lib/api";

type Instance = { id: string; hostname: string; ownerId: string; plan: string; status: string; ip: string; nodeId: string; os: string; createdAt: string; usage: { cpu: number; ram: number; disk: number } };
type Customer = { id: string; name: string; email: string; status: string; joinedAt: string; lastLoginAt: string; instanceCount: number; mrrNgn: number; openTickets: number };
type Node = { id: string; name: string; status: string; region: string; ip: string; kernel: string; agentVersion: string; cpuPct: number; ramPct: number; diskPct: number; instanceCount: number; uptimeDays: number; lastHeartbeat: string };
type Plan = { id: string; slug: string; name: string; description: string; cpu: number; ramMb: number; storageGb: number; priceNgn: number; status: string };

const STATUS_TONE: Record<string, "accent" | "warn" | "danger" | "info" | "muted"> = {
  Running: "accent",
  Stopped: "muted",
  Error: "danger",
  Suspended: "warn",
  Creating: "info",
};

function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" });
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleDateString("en-NG", { month: "short", day: "numeric" }) + " · " + new Date(iso).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" });
}

export default function InstanceDetailPage() {
  const params = useParams<{ id: string }>();
  const [inst, setInst] = useState<Instance | null>(null);
  const [owner, setOwner] = useState<Customer | null>(null);
  const [node, setNode] = useState<Node | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const i = await api().get(`/v1/admin/instances/${params.id}`) as Instance;
        setInst(i ?? null);
        if (i) {
          const [c, n] = await Promise.all([
            api().get(`/v1/admin/customers/${i.ownerId}`) as Promise<Customer>,
            api().get(`/v1/admin/nodes/${i.nodeId}`) as Promise<Node>,
          ]);
          setOwner(c ?? null);
          setNode(n ?? null);
        }
      } catch (err) {
        console.error("Failed to load instance", err);
      }
    };
    void load();
  }, [params.id]);

  if (!inst) {
    return (
      <div className="space-y-4">
        <PageHead title="Instance not found" />
        <p className="text-sm text-text-muted">We could not find that instance. <Link href="/instances" className="text-accent hover:underline">Back to Instances.</Link></p>
      </div>
    );
  }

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
            <button type="button" onClick={async () => { try { await api().post(`/v1/admin/instances/${inst.id}/resume`, {}); toast.success(`${inst.hostname} started`); } catch { toast.error("Action failed"); } }} className={btnGhost}>Start</button>
          )}
          {inst.status === "Running" && (
            <button type="button" onClick={async () => { try { await api().post(`/v1/admin/instances/${inst.id}/suspend`, {}); toast.success(`${inst.hostname} stopped`); } catch { toast.error("Action failed"); } }} className={btnGhost}>Stop</button>
          )}
          {inst.status !== "Suspended" && (
            <button type="button" onClick={async () => { try { await api().post(`/v1/admin/instances/${inst.id}/suspend`, {}); toast.success(`${inst.hostname} suspended`); } catch { toast.error("Action failed"); } }} className="press rounded-sm border border-warning/50 px-4 py-2 text-sm font-semibold text-warning hover:border-warning">Suspend</button>
          )}
        </div>
      </div>

      <div role="tablist" aria-label="Instance tabs" className="flex gap-1 border-b border-border">
        {(["overview", "logs"] as const).map((t) => (
          <button key={t} role="tab" aria-selected={false} className="press px-4 py-2 text-sm capitalize text-text-muted hover:text-text">{t === "logs" ? "Logs (admin)" : "Overview"}</button>
        ))}
      </div>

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
    </div>
  );
}