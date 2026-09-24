"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { StatusDot, CopyField, EmptyState } from "@nairacloud/ui";
import { ArrowLeft, Play, Stop, ArrowClockwise, TerminalWindow, HardDrive, ShieldCheck, Pulse, GearSix, HardDrives } from "@phosphor-icons/react";
import { toast } from "sonner";
import { io, type Socket } from "socket.io-client";
import { api } from "@/lib/api";
import { ConfirmDialog } from "@/components/confirm-dialog";

type Instance = {
  id: string;
  hostname: string;
  status: string;
  plan: string;
  ip: string;
  sshHost: string;
  sshPort: number;
  node: string;
  region: string;
  os: string;
  createdAt: string;
  expiresAt: string;
  autoRenew: boolean;
  authMethod: "ssh-key" | "password";
  rootPassword?: string;
  usage: { cpu: number; ram: number; disk: number };
};
type Plan = { id: string; slug: string; name: string; description: string; cpu: number; ramMb: number; storageGb: number; priceNgn: number; status: string };

type MetricPoint = {
  timestamp: string;
  cpuPct: number;
  ramMb: number;
  diskGb: number;
  networkMb: number;
};

const TABS = [
  { id: "Overview", icon: HardDrives },
  { id: "Console", icon: TerminalWindow },
  { id: "Metrics", icon: Pulse },
  { id: "Networking", icon: ShieldCheck },
  { id: "Backups", icon: HardDrive },
  { id: "Settings", icon: GearSix },
] as const;
type Tab = (typeof TABS)[number]["id"];

function normalizeInstance(raw: Record<string, unknown>): Instance {
  const plan = raw.plan;
  const node = raw.node as { name?: string; region?: string; ip?: string } | null | undefined;
  const subscription = raw.subscription as { nextBillingDate?: string } | null | undefined;
  const usage = raw.usage as Instance["usage"] | undefined;
  const sshPort = Number(raw.sshPort ?? 22) || 22;
  const privateIp = String(raw.ip ?? "");
  const sshHost = node?.ip || privateIp || "";
  return {
    id: String(raw.id ?? ""),
    hostname: String(raw.hostname ?? ""),
    status: String(raw.status ?? ""),
    plan: typeof raw.plan === "string" ? raw.plan : String((raw.plan as { name?: string } | null)?.name ?? ""),
    ip: privateIp,
    sshHost,
    sshPort,
    node: typeof node === "string" ? node : String(node?.name ?? ""),
    region: String(raw.region ?? node?.region ?? ""),
    os: String(raw.os ?? raw.image ?? ""),
    createdAt: String(raw.createdAt ?? ""),
    expiresAt: String(raw.expiresAt ?? subscription?.nextBillingDate ?? ""),
    autoRenew: Boolean(raw.autoRenew ?? true),
    authMethod: raw.authMethod === "password" ? "password" : "ssh-key",
    rootPassword: String(raw.rootPassword ?? ""),
    usage: usage ?? { cpu: 0, ram: 0, disk: 0 },
  };
}

function isRunningStatus(status: string): boolean {
  return status === "Running" || status === "RUNNING";
}

function sshCommand(host: string, port: number): string | null {
  if (!host) return null;
  const base = `ssh root@${host}`;
  return port && port !== 22 ? `${base} -p ${port}` : base;
}

export default function InstanceDetailPage() {
  return (
    <Suspense fallback={<div className="pt-12"><p className="text-sm text-text-muted">Loading instance…</p></div>}>
      <InstanceDetailInner />
    </Suspense>
  );
}

function InstanceDetailInner() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = (searchParams.get("tab") as Tab | null);
  const [instance, setInstance] = useState<Instance | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>(initialTab && TABS.some((t) => t.id === initialTab) ? initialTab : "Overview");
  const [confirm, setConfirm] = useState<"rebuild" | "delete" | "destroy" | null>(null);

  useEffect(() => {
    const t = searchParams.get("tab") as Tab | null;
    if (t && TABS.some((x) => x.id === t)) setTab(t);
  }, [searchParams]);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const [inst, pl] = await Promise.all([
          api().get(`/v1/instances/${params.id}`) as Promise<Record<string, unknown>>,
          api().get("/v1/plans") as Promise<Plan[]>,
        ]);
        setInstance(inst ? normalizeInstance(inst) : null);
        setPlans(pl ?? []);
      } catch (err) {
        console.error("Failed to load instance", err);
        setInstance(null);
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [params.id]);

  const plan = instance
    ? plans.find((p) => p.name === instance.plan || p.slug === instance.plan.toLowerCase() || p.name.toLowerCase() === instance.plan.toLowerCase())
    : undefined;

  useEffect(() => {
    if (loading || instance) return;
    const t = setTimeout(() => router.push("/dashboard/instances"), 2500);
    return () => clearTimeout(t);
  }, [instance, loading, router]);

  if (loading) {
    return (
      <div className="pt-12">
        <p className="text-sm text-text-muted">Loading instance…</p>
      </div>
    );
  }

  if (!instance) {
    return (
      <div className="pt-12">
        <EmptyState title="Instance not found" body="That instance is gone or the link is wrong." action={<button onClick={() => router.push("/dashboard/instances")} className="press mt-4 inline-flex items-center justify-center rounded-md bg-accent px-4 py-2 text-sm font-bold text-accent-fg hover:bg-accent-hover transition-colors">Back to instances</button>} />
      </div>
    );
  }

  return (
    <div className="max-w-6xl">
      <div className="mb-4">
        <button onClick={() => router.push("/dashboard/instances")} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-text-muted hover:text-text transition-colors">
          <ArrowLeft size={14} /> Back to Instances
        </button>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-border/60 pb-8">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-mono text-2xl font-bold tracking-tight text-text">{instance.hostname}</h1>
            <StatusDot status={instance.status as "Running" | "Stopped" | "Error" | "Suspended" | "Creating" | "Paused"} />
          </div>
          <div className="mt-2 flex items-center gap-3 text-sm text-text-muted">
            <span className="font-mono text-[11px] uppercase tracking-wider">{instance.plan}</span>
            <span aria-hidden>&middot;</span>
            <span>{instance.os}</span>
            <span aria-hidden>&middot;</span>
            <span>{instance.region}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {instance.status === "Paused" || instance.status === "SUSPENDED" ? (
            <button type="button" onClick={() => router.push("/dashboard/billing/wallet")} className="press flex items-center gap-2 rounded-md bg-warning px-4 py-2 text-sm font-bold text-bg hover:bg-warning/90 transition-colors">
              Renew to Unpause
            </button>
          ) : !isRunningStatus(instance.status) ? (
            <button type="button" onClick={async () => { try { await api().post(`/v1/instances/${instance.id}/action`, { action: "START" }); toast.success(`${instance.hostname} starting`); } catch { toast.error("Action failed"); } }} className="press flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-bold text-accent-fg hover:bg-accent-hover transition-colors"><Play size={16} weight="fill" /> Start</button>
          ) : (
            <button type="button" onClick={async () => { try { await api().post(`/v1/instances/${instance.id}/action`, { action: "STOP" }); toast.success(`${instance.hostname} stopping`); } catch { toast.error("Action failed"); } }} className="press flex items-center gap-2 rounded-md border border-border bg-surface-hover/30 px-4 py-2 text-sm font-medium hover:border-border-hover hover:bg-surface-hover transition-colors"><Stop size={16} weight="fill" className="text-text-muted" /> Stop</button>
          )}
          {instance.status !== "Paused" && instance.status !== "SUSPENDED" && (
            <button type="button" onClick={() => setConfirm("rebuild")} className="press flex items-center gap-2 rounded-md border border-border bg-surface-hover/30 px-4 py-2 text-sm font-medium hover:border-border-hover hover:bg-surface-hover transition-colors"><ArrowClockwise size={16} className="text-text-muted" /> Rebuild</button>
          )}
        </div>
      </div>

      {(instance.status === "Paused" || instance.status === "SUSPENDED") && (
        <div className="mb-8 rounded-md border border-warning/40 bg-warning/5 p-4 text-sm text-text">
          <strong className="text-warning">Instance Paused.</strong> Your prepaid cycle has ended. Please fund your wallet and renew the subscription to restore access and avoid data loss.
        </div>
      )}

      <div className="flex gap-2 overflow-x-auto border-b border-border/60" role="tablist" aria-label="Instance sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-3.5 text-sm font-medium transition-colors ${tab === t.id ? "border-accent text-text" : "border-transparent text-text-muted hover:text-text hover:border-border"}`}
          >
            <t.icon size={16} weight={tab === t.id ? "fill" : "regular"} className={tab === t.id ? "text-accent" : "text-text-muted"} />
            {t.id}
          </button>
        ))}
      </div>

      <div className="pt-8 pb-12">
        {tab === "Overview" && <OverviewTab instance={instance} plan={plan ?? null} />}
        {tab === "Console" && <ConsoleTab id={instance.id} ip={instance.sshHost} hostname={instance.hostname} status={instance.status} />}
        {tab === "Metrics" && <MetricsTab id={instance.id} planName={instance.plan} plan={plan ?? null} />}
        {tab === "Networking" && <NetworkingTab ip={instance.sshHost} />}
        {tab === "Backups" && <BackupsTab planName={instance.plan} />}
        {tab === "Settings" && (
          <SettingsTab
            instanceId={instance.id}
            hostname={instance.hostname}
            autoRenew={instance.autoRenew}
            onAutoRenewChange={(v) => setInstance((prev) => (prev ? { ...prev, autoRenew: v } : prev))}
            onRequestRebuild={() => setConfirm("rebuild")}
            onRequestDestroy={() => setConfirm("destroy")}
          />
        )}
      </div>

      <ConfirmDialog
        open={confirm === "rebuild"}
        title={`Rebuild ${instance.hostname}?`}
        body="The operating system is reinstalled from the image and all data on the disk is destroyed. This action is irreversible."
        confirmLabel="Rebuild instance"
        onClose={() => setConfirm(null)}
        onConfirm={async () => { try { await api().post(`/v1/instances/${instance.id}/action`, { action: "REBUILD" }); toast.success(`${instance.hostname} rebuild started`); } catch { toast.error("Rebuild failed"); } setConfirm(null); }}
      />
      <ConfirmDialog
        open={confirm === "destroy"}
        title={`Destroy ${instance.hostname}?`}
        body="The instance and all of its data will be permanently erased from the server and cannot be recovered. Type the hostname to confirm."
        confirmLabel="Destroy instance"
        requireText={instance.hostname}
        onClose={() => setConfirm(null)}
        onConfirm={async () => { try { await api().del(`/v1/instances/${instance.id}`); toast.success(`${instance.hostname} destroyed`); router.push("/dashboard/instances"); } catch { toast.error("Failed to destroy instance"); setConfirm(null); } }}
      />
    </div>
  );
}

function OverviewTab({ instance, plan }: { instance: Instance; plan: Plan | null }) {
  const uptime = isRunningStatus(instance.status) ? hoursSince(instance.createdAt) : null;
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
      <div className="lg:col-span-2 space-y-8">

        <section>
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-text-muted">Connection</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex-1"><CopyField value={instance.sshHost || "—"} label="Address" /></div>
            <div className="flex-1"><CopyField value={instance.sshPort ? String(instance.sshPort) : "22"} label="SSH Port" /></div>
            <div className="flex-1 sm:col-span-2"><CopyField value={sshCommand(instance.sshHost, instance.sshPort) ?? "—"} label="SSH Command" /></div>
            {instance.authMethod === "password" && instance.rootPassword ? (
              <div className="flex-1 sm:col-span-2"><CopyField value={instance.rootPassword} label="Root Password" /></div>
            ) : null}
          </div>
        </section>

        <section>
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-text-muted">Configuration</h2>
          <div className="overflow-hidden rounded-md border border-border/60 bg-surface/30">
            <dl className="divide-y divide-border/40">
              <SpecRow k="Plan" v={instance.plan || "—"} mono />
              <SpecRow k="OS Image" v={instance.os || "—"} mono />
              <SpecRow k="Compute" v={plan ? `${plan.cpu} vCPU, ${plan.ramMb / 1024}GB RAM` : "—"} mono />
              <SpecRow k="Storage" v={plan ? `${plan.storageGb}GB NVMe SSD` : "—"} mono />
            </dl>
          </div>
        </section>

        <section>
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-text-muted">Lifecycle</h2>
          <div className="overflow-hidden rounded-md border border-border/60 bg-surface/30">
            <dl className="divide-y divide-border/40">
              <SpecRow k="Status" v={instance.status} />
              <SpecRow k="Region" v={instance.region || "—"} />
              <SpecRow k="Physical Node" v={instance.node || "—"} mono />
              <SpecRow k="Created" v={instance.createdAt ? new Date(instance.createdAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" }) : "—"} />
              <SpecRow k="Uptime" v={uptime ?? "—"} mono />
            </dl>
          </div>
        </section>

      </div>
    </div>
  );
}

function SpecRow({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center py-3 px-4 gap-1 sm:gap-4 hover:bg-surface-hover/30 transition-colors">
      <dt className="w-40 shrink-0 text-sm font-medium text-text-muted">{k}</dt>
      <dd className={`text-sm text-text ${mono ? "font-mono text-[13px]" : ""}`}>{v}</dd>
    </div>
  );
}

function hoursSince(iso: string): string {
  const h = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000));
  if (h < 1) return "<1h";
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

function ConsoleTab({ id, ip, hostname, status }: { id: string; ip: string; hostname: string; status: string }) {
  const [tokenInfo, setTokenInfo] = useState<{ token: string; expiresIn: number; namespace: string } | null>(null);
  const [connectStatus, setConnectStatus] = useState<"idle" | "fetching" | "ready" | "subscribed" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isRunningStatus(status)) {
      setConnectStatus("error");
      setErrorMsg("Console is only available when the instance is running.");
      return;
    }

    let socket: Socket | null = null;
    let cancelled = false;

    const run = async () => {
      setConnectStatus("fetching");
      setErrorMsg(null);
      try {
        const data = await api().get(`/v1/instances/${id}/console-token`) as { token: string; expiresIn: number; namespace: string };
        if (cancelled) return;
        setTokenInfo(data);
        setConnectStatus("ready");

        const wsBase = process.env.NEXT_PUBLIC_WS_URL;
        if (wsBase) {
          const namespace = data.namespace || "/ws";
          socket = io(`${wsBase}${namespace}`, { withCredentials: true, transports: ["websocket", "polling"] });
          socket.on("connect", () => {
            socket?.emit("console.subscribe", { instanceId: id, token: data.token });
          });
          socket.on("instance.provisioning.progress", (payload: { instanceId?: string; step?: string }) => {
            if (payload?.instanceId === id && payload.step === "console-attached") {
              setConnectStatus("subscribed");
            }
          });
          socket.on("error", (err: { message?: string }) => {
            setConnectStatus("error");
            setErrorMsg(err?.message ?? "Console connection failed");
          });
          socket.on("connect_error", () => {
            setConnectStatus("ready");
            setErrorMsg("WebSocket unavailable — session token is still valid for 60s.");
          });
        }
      } catch (err) {
        if (cancelled) return;
        setConnectStatus("error");
        setErrorMsg(err instanceof Error ? err.message : "Failed to fetch console token");
      }
    };

    void run();
    return () => {
      cancelled = true;
      socket?.disconnect();
    };
  }, [id, status]);

  return (
    <div className="max-w-4xl space-y-6">
      <div className="rounded-md border border-border/60 bg-surface/30 p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface text-accent">
            <TerminalWindow size={20} weight="fill" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-text">Console session</h2>
            <p className="text-sm text-text-muted font-mono">{hostname}{ip ? ` · ${ip}` : ""}</p>
          </div>
        </div>

        {connectStatus === "fetching" && <p className="text-sm text-text-muted">Requesting console token…</p>}
        {connectStatus === "ready" && (
          <p className="text-sm text-success font-medium">Console session ready ({tokenInfo?.expiresIn ?? 60}s)</p>
        )}
        {connectStatus === "subscribed" && (
          <p className="text-sm text-success font-medium">Connected — console channel attached</p>
        )}
        {errorMsg && <p className="text-sm text-danger">{errorMsg}</p>}

        {tokenInfo && (
          <dl className="divide-y divide-border/40 rounded-md border border-border/40 overflow-hidden">
            <SpecRow k="Hostname" v={hostname} mono />
            <SpecRow k="IP" v={ip || "—"} mono />
            <SpecRow k="Namespace" v={tokenInfo.namespace} mono />
            <SpecRow k="Token TTL" v={`${tokenInfo.expiresIn}s`} mono />
          </dl>
        )}

        <p className="text-xs text-text-muted leading-relaxed">
          Use SSH for a full interactive shell: <span className="font-mono text-text">{ip ? `ssh root@${ip}` : "ssh root@&lt;ip&gt;"}</span>.
          The browser console attaches via a short-lived token; refresh this tab to renew.
        </p>
      </div>
    </div>
  );
}

type Range = "1h" | "24h" | "7d";

function MiniChart({ points, color }: { points: number[]; color: string }) {
  const w = 260;
  const h = 56;
  if (points.length === 0) {
    return <div className="flex h-14 items-center justify-center text-xs text-text-muted">No data</div>;
  }
  const max = Math.max(...points, 1);
  const step = points.length > 1 ? w / (points.length - 1) : w;
  const line = points.map((v, i) => `${(i * step).toFixed(1)},${(h - (v / max) * h).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-14 w-full" preserveAspectRatio="none" role="img" aria-label="Resource trend chart">
      <polygon points={`0,${h} ${line} ${w},${h}`} fill={color} opacity="0.12" />
      <polyline points={line} fill="none" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function MetricsTab({ id, planName, plan }: { id: string; planName: string; plan: Plan | null }) {
  const [range, setRange] = useState<Range>("24h");
  const [points, setPoints] = useState<MetricPoint[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const data = await api().get(`/v1/instances/${id}/metrics?range=${range}`) as { range: string; points: MetricPoint[] };
        if (!cancelled) setPoints(Array.isArray(data.points) ? data.points : []);
      } catch {
        if (!cancelled) {
          setPoints([]);
          toast.error("Failed to load metrics");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [id, range]);

  const cpu = points.map((p) => p.cpuPct);
  const ram = points.map((p) => p.ramMb);
  const disk = points.map((p) => p.diskGb);
  const net = points.map((p) => p.networkMb);

  return (
    <div className="max-w-4xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-lg font-semibold text-text">Live metrics</h2>
          <p className="mt-1 text-sm text-text-muted">
            Resource usage on your {planName || "instance"} plan
            {plan ? ` (${plan.cpu}c / ${plan.ramMb / 1024}g)` : ""}.
          </p>
        </div>
        <div className="flex gap-1 rounded-md border border-border bg-surface/50 p-1" role="group" aria-label="Time range">
          {(["1h", "24h", "7d"] as Range[]).map((r) => (
            <button key={r} type="button" onClick={() => setRange(r)} aria-pressed={range === r} className={`rounded-sm px-3 py-1.5 text-xs font-medium transition-colors ${range === r ? "bg-bg text-text shadow-sm" : "text-text-muted hover:text-text"}`}>{r}</button>
          ))}
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-text-muted">Loading metrics…</p>
      ) : points.length === 0 ? (
        <div className="rounded-md border border-border/60 bg-surface/30 p-10 text-center">
          <p className="text-sm font-medium text-text">No metrics yet</p>
          <p className="mt-2 text-sm text-text-muted">Samples appear once the node agent reports usage for this range.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <ChartCard label="CPU Utilization" peakLabel={`${Math.round(peak(cpu))}%`} color="var(--accent)" points={cpu} />
          <ChartCard label="Memory Usage" peakLabel={`${formatPeak(peak(ram), "MB")}`} color="var(--info)" points={ram} />
          <ChartCard label="Disk Usage" peakLabel={`${formatPeak(peak(disk), "GB")}`} color="var(--warning)" points={disk} />
          <ChartCard label="Network Traffic" peakLabel={`${formatPeak(peak(net), "MB")}`} color="var(--text)" points={net} />
        </div>
      )}
      <p className="mt-6 font-mono text-[10px] uppercase tracking-wider text-text-muted/60">Metrics from node agent · range {range}</p>
    </div>
  );
}

function peak(points: number[]): number {
  return points.reduce((a, b) => Math.max(a, b), 0);
}

function formatPeak(value: number, unit: "MB" | "GB"): string {
  if (unit === "MB" && value >= 1024) return `${(value / 1024).toFixed(1)} GB`;
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${unit}`;
}

function ChartCard({ label, peakLabel, color, points }: { label: string; peakLabel: string; color: string; points: number[] }) {
  return (
    <div className="overflow-hidden rounded-md border border-border/60 bg-surface/30">
      <div className="flex items-center justify-between border-b border-border/40 px-4 py-3">
        <span className="text-sm font-medium text-text">{label}</span>
        <span className="font-mono text-xs text-text-muted">Peak: {peakLabel}</span>
      </div>
      <div className="p-4 bg-bg/50"><MiniChart points={points} color={color} /></div>
    </div>
  );
}

function NetworkingTab({ ip }: { ip: string }) {
  return (
    <div className="max-w-4xl">
      <div className="mb-8 max-w-sm">
        <CopyField value={ip || "—"} label="Public IP Address" />
      </div>

      <div className="mb-4">
        <h2 className="text-lg font-semibold text-text">Platform network defaults</h2>
        <p className="mt-1 text-sm text-text-muted">These are documented platform defaults for all instances — not live per-instance firewall rules.</p>
      </div>

      <div className="overflow-x-auto rounded-md border border-border/60 bg-surface/30">
        <table className="w-full min-w-[600px] text-left text-sm">
          <thead>
            <tr className="border-b border-border/60 bg-surface-hover/20 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              <th className="px-5 py-3">Protocol</th>
              <th className="px-5 py-3">Port Range</th>
              <th className="px-5 py-3">Action</th>
              <th className="px-5 py-3">Notes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/40">
            <FirewallRow p="TCP" port="22" rule="Allow" note="SSH access (platform default)" />
            <FirewallRow p="TCP" port="25" rule="Block" note="Outbound SMTP blocked (anti-spam)" block />
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-[13px] text-text-muted">Per-instance firewall management is not available yet. Custom rules cannot be edited from this panel.</p>
    </div>
  );
}

function FirewallRow({ p, port, rule, note, block }: { p: string; port: string; rule: string; note: string; block?: boolean }) {
  return (
    <tr className={`transition-colors hover:bg-surface-hover/40 ${block ? "bg-danger/5" : ""}`}>
      <td className={`px-5 py-3.5 font-mono text-xs ${block ? "text-danger" : "text-text"}`}>{p}</td>
      <td className={`px-5 py-3.5 font-mono text-xs ${block ? "text-danger" : "text-text"}`}>{port}</td>
      <td className="px-5 py-3.5">
        <span className={`inline-flex items-center rounded-sm px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${block ? "bg-danger/10 text-danger" : "bg-success/10 text-success"}`}>{rule}</span>
      </td>
      <td className={`px-5 py-3.5 text-xs ${block ? "text-danger/80" : "text-text-muted"}`}>{note}</td>
    </tr>
  );
}

function BackupsTab({ planName }: { planName: string }) {
  return (
    <div className="max-w-xl rounded-md border border-border/60 bg-surface/30 p-8 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-surface-hover text-text-muted mb-4">
        <HardDrive size={24} weight="fill" />
      </div>
      <h2 className="text-lg font-semibold text-text">Backups unavailable</h2>
      <p className="mt-2 text-sm text-text-muted leading-relaxed">
        Backups are not available yet{planName ? ` on the ${planName} plan` : " on this plan"}. Snapshot scheduling and restore will appear here when the backups API ships.
      </p>
    </div>
  );
}

function SettingsTab({
  instanceId,
  hostname,
  autoRenew,
  onAutoRenewChange,
  onRequestRebuild,
  onRequestDestroy,
}: {
  instanceId: string;
  hostname: string;
  autoRenew: boolean;
  onAutoRenewChange: (v: boolean) => void;
  onRequestRebuild: () => void;
  onRequestDestroy: () => void;
}) {
  const [name, setName] = useState(hostname);
  const [renewing, setRenewing] = useState(false);
  const valid = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(name.trim()) && name.trim().length >= 3 && name.trim().length <= 24;

  const toggleAutoRenew = async () => {
    const next = !autoRenew;
    setRenewing(true);
    try {
      await api().patch(`/v1/instances/${instanceId}`, { autoRenew: next });
      onAutoRenewChange(next);
      toast.success(next ? "Auto-renew enabled" : "Auto-renew disabled");
    } catch {
      toast.error("Failed to update auto-renew");
    } finally {
      setRenewing(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-8">

      <section>
        <h2 className="text-lg font-semibold text-text mb-4">Rename instance</h2>
        <div className="rounded-md border border-border/60 bg-surface/30 p-6">
          <label htmlFor="rename" className="block text-sm font-medium text-text-muted mb-3">Instance Hostname</label>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex flex-1 items-center rounded-md border border-border bg-bg px-3 focus-within:border-accent focus-within:ring-1 focus-within:ring-accent/30 transition-all">
              <input id="rename" value={name} onChange={(e) => setName(e.target.value.toLowerCase())} spellCheck={false} className="w-full bg-transparent py-2.5 font-mono text-sm focus:outline-none text-text" />
              <span className="font-mono text-[13px] text-text-muted">.nairacloud.app</span>
            </div>
            <button type="button" disabled={!valid || name.trim() === hostname} onClick={async () => { try { await api().patch(`/v1/instances/${instanceId}`, { hostname: name.trim() }); toast.success(`Renamed to ${name.trim()}.nairacloud.app`); } catch { toast.error("Rename failed"); } }} className="press rounded-md bg-accent px-5 py-2.5 text-sm font-bold text-accent-fg hover:bg-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed">Save changes</button>
          </div>
        </div>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-text mb-4">Billing & Renewal</h2>
        <div className="rounded-md border border-border/60 bg-surface/30 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-medium text-text">Auto-Renew Subscription</h3>
            <p className="mt-1 text-sm text-text-muted max-w-sm">Automatically deduct the monthly fee from your Wallet balance to prevent the instance from pausing.</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={autoRenew}
            disabled={renewing}
            onClick={() => void toggleAutoRenew()}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-bg disabled:opacity-50 ${autoRenew ? "bg-accent" : "bg-border"}`}
          >
            <span aria-hidden="true" className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${autoRenew ? "translate-x-5" : "translate-x-0"}`} />
          </button>
        </div>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-danger mb-4">Danger Zone</h2>
        <div className="rounded-md border border-danger/30 bg-danger/5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6">
            <div>
              <h3 className="font-semibold text-text">Rebuild OS</h3>
              <p className="mt-1 text-sm text-text-muted">Reinstall the operating system. <strong className="text-danger">Disk data will be permanently destroyed.</strong></p>
            </div>
            <button type="button" onClick={onRequestRebuild} className="press shrink-0 rounded-md border border-danger/40 bg-surface px-4 py-2 text-sm font-medium text-danger hover:bg-danger hover:text-bg transition-colors">Rebuild...</button>
          </div>
          <div className="border-t border-danger/20"></div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6">
            <div>
              <h3 className="font-semibold text-danger">Destroy instance</h3>
              <p className="mt-1 text-sm text-text-muted">Permanently delete the instance and all its data. <strong className="text-danger">This cannot be undone.</strong></p>
            </div>
            <button type="button" onClick={onRequestDestroy} className="press shrink-0 rounded-md bg-danger px-4 py-2 text-sm font-bold text-bg hover:opacity-90 transition-colors">Destroy...</button>
          </div>
        </div>
      </section>

    </div>
  );
}
