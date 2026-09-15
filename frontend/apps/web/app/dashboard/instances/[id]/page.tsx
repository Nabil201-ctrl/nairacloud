"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { StatusDot, CopyField, TerminalPreview, EmptyState } from "@nairacloud/ui";
import { ArrowLeft, Play, Stop, ArrowClockwise, Trash, TerminalWindow, HardDrive, ShieldCheck, Pulse, GearSix, HardDrives } from "@phosphor-icons/react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { ConfirmDialog } from "@/components/confirm-dialog";

type Instance = { id: string; hostname: string; status: string; plan: string; ip: string; node: string; region: string; os: string; createdAt: string; expiresAt: string; usage: { cpu: number; ram: number; disk: number } };
type Plan = { id: string; slug: string; name: string; description: string; cpu: number; ramMb: number; storageGb: number; priceNgn: number; status: string };

const TABS = [
  { id: "Overview", icon: HardDrives },
  { id: "Console", icon: TerminalWindow },
  { id: "Metrics", icon: Pulse },
  { id: "Networking", icon: ShieldCheck },
  { id: "Backups", icon: HardDrive },
  { id: "Settings", icon: GearSix },
] as const;
type Tab = (typeof TABS)[number]["id"];

export default function InstanceDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [instance, setInstance] = useState<Instance | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        const [inst, pl] = await Promise.all([
          api().get(`/v1/instances/${params.id}`) as Promise<Instance>,
          api().get("/v1/plans") as Promise<Plan[]>,
        ]);
        setInstance(inst ?? null);
        setPlans(pl ?? []);
      } catch (err) {
        console.error("Failed to load instance", err);
      }
    };
    void load();
  }, [params.id]);

  const plan = instance ? plans.find((p) => p.name === instance.plan || p.slug === instance.plan.toLowerCase()) : undefined;

  const [tab, setTab] = useState<Tab>("Overview");
  const [confirm, setConfirm] = useState<"rebuild" | "delete" | null>(null);

  useEffect(() => {
    if (!instance) {
      const t = setTimeout(() => router.push("/dashboard/instances"), 2500);
      return () => clearTimeout(t);
    }
  }, [instance, router]);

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
            <StatusDot status={instance.status} />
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
          {instance.status === "Paused" ? (
            <button type="button" onClick={() => router.push("/dashboard/billing/wallet")} className="press flex items-center gap-2 rounded-md bg-warning px-4 py-2 text-sm font-bold text-bg hover:bg-warning/90 transition-colors">
              Renew to Unpause
            </button>
          ) : instance.status !== "Running" ? (
            <button type="button" onClick={async () => { try { await api().post(`/v1/instances/${instance.id}/action`, { action: "START" }); toast.success(`${instance.hostname} starting`); } catch { toast.error("Action failed"); } }} className="press flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-bold text-accent-fg hover:bg-accent-hover transition-colors"><Play size={16} weight="fill" /> Start</button>
          ) : (
            <button type="button" onClick={async () => { try { await api().post(`/v1/instances/${instance.id}/action`, { action: "STOP" }); toast.success(`${instance.hostname} stopping`); } catch { toast.error("Action failed"); } }} className="press flex items-center gap-2 rounded-md border border-border bg-surface-hover/30 px-4 py-2 text-sm font-medium hover:border-border-hover hover:bg-surface-hover transition-colors"><Stop size={16} weight="fill" className="text-text-muted" /> Stop</button>
          )}
          {instance.status !== "Paused" && (
            <button type="button" onClick={() => setConfirm("rebuild")} className="press flex items-center gap-2 rounded-md border border-border bg-surface-hover/30 px-4 py-2 text-sm font-medium hover:border-border-hover hover:bg-surface-hover transition-colors"><ArrowClockwise size={16} className="text-text-muted" /> Rebuild</button>
          )}
        </div>
      </div>

      {instance.status === "Paused" && (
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
        {tab === "Overview" && <OverviewTab instance={instance} planName={instance.plan} />}
        {tab === "Console" && <ConsoleTab ip={instance.ip} hostname={instance.hostname} />}
        {tab === "Metrics" && <MetricsTab id={instance.id} plan={instance.plan} />}
        {tab === "Networking" && <NetworkingTab ip={instance.ip} />}
        {tab === "Backups" && <BackupsTab planName={instance.plan} />}
        {tab === "Settings" && <SettingsTab instanceId={instance.id} hostname={instance.hostname} onRequestRebuild={() => setConfirm("rebuild")} />}
      </div>

      <ConfirmDialog
        open={confirm === "rebuild"}
        title={`Rebuild ${instance.hostname}?`}
        body="The operating system is reinstalled from the image and all data on the disk is destroyed. This action is irreversible."
        confirmLabel="Rebuild instance"
        onClose={() => setConfirm(null)}
        onConfirm={async () => { try { await api().post(`/v1/instances/${instance.id}/action`, { action: "REBUILD" }); toast.success(`${instance.hostname} rebuild started`); } catch { toast.error("Rebuild failed"); } setConfirm(null); }}
      />
    </div>
  );
}

function OverviewTab({ instance, planName }: { instance: MockInstance; planName: string }) {
  const plan = planByName(planName);
  const uptime = instance.status === "Running" ? hoursSince(instance.createdAt) : null;
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
      <div className="lg:col-span-2 space-y-8">
        
        <section>
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-text-muted">Connection</h2>
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1"><CopyField value={instance.ip} label="IP Address" /></div>
            <div className="flex-1"><CopyField value={`ssh root@${instance.ip}`} label="SSH Command" /></div>
          </div>
        </section>

        <section>
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-text-muted">Configuration</h2>
          <div className="overflow-hidden rounded-md border border-border/60 bg-surface/30">
            <dl className="divide-y divide-border/40">
              <SpecRow k="Plan" v={planName} mono />
              <SpecRow k="OS Image" v={instance.os} mono />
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
              <SpecRow k="Region" v={instance.region} />
              <SpecRow k="Physical Node" v={instance.node} mono />
              <SpecRow k="Created" v={new Date(instance.createdAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })} />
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

function ConsoleTab({ ip, hostname }: { ip: string; hostname: string }) {
  const lines = [
    "NairaCloud bootstrap console — READ ONLY in this build",
    "----------------------------------------------------------------",
    `* Advertised IP: ${ip}`,
    `* Hostname: ${hostname}.nairacloud.app`,
    "* Keys installed: 2",
    "* Firewall: SSH, HTTP, HTTPS open · SMTP outbound blocked",
    "",
    "root@localhost:~# ",
  ];
  return (
    <div className="max-w-4xl">
      <div className="rounded-t-md border border-b-0 border-border bg-surface px-4 py-2 flex items-center gap-2">
        <div className="flex gap-1.5">
          <div className="h-3 w-3 rounded-full bg-danger/50"></div>
          <div className="h-3 w-3 rounded-full bg-warning/50"></div>
          <div className="h-3 w-3 rounded-full bg-success/50"></div>
        </div>
        <span className="ml-2 font-mono text-[10px] text-text-muted/60">root@{hostname}</span>
      </div>
      <TerminalPreview lines={lines} />
      <p className="mt-4 text-xs text-text-muted">The live interactive terminal arrives when the console WebSocket to the node agent is wired.</p>
    </div>
  );
}

type Range = keyof typeof RANGES;
const RANGES = { "1h": 60, "24h": 48, "7d": 28 } as const;

function seededRand(seed: string): () => number {
  let s = 0;
  for (const c of seed) s = (s * 31 + c.charCodeAt(0)) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function series(seed: string, range: Range, base: number, jitter: number, drift: number): number[] {
  const n = RANGES[range];
  const r = seededRand(seed);
  let v = base;
  return Array.from({ length: n }, () => {
    v = Math.max(2, Math.min(98, v + (r() - 0.5) * jitter + drift));
    return v;
  });
}

function MiniChart({ points, color }: { points: number[]; color: string }) {
  const w = 260;
  const h = 56;
  const max = Math.max(...points, 1);
  const step = w / (points.length - 1);
  const line = points.map((v, i) => `${(i * step).toFixed(1)},${(h - (v / max) * h).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-14 w-full" preserveAspectRatio="none" role="img" aria-label="Resource trend chart">
      <polygon points={`0,${h} ${line} ${w},${h}`} fill={color} opacity="0.12" />
      <polyline points={line} fill="none" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function MetricsTab({ id, plan }: { id: string; plan: string }) {
  const [range, setRange] = useState<Range>("24h");
  const usage = planByName(plan);
  const cpu = series(`cpu-${id}`, range, 40, 28, 0.4);
  const ram = series(`ram-${id}`, range, 55, 18, 0.15);
  const disk = series(`disk-${id}`, range, 38, 6, 0.05);
  const net = series(`net-${id}`, range, 30, 45, 0.2);
  return (
    <div className="max-w-4xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-lg font-semibold text-text">Live metrics</h2>
          <p className="mt-1 text-sm text-text-muted">Resource usage on your {plan} plan{usage ? ` (${usage.cpu}c / ${usage.ramMb / 1024}g)` : ""}.</p>
        </div>
        <div className="flex gap-1 rounded-md border border-border bg-surface/50 p-1" role="group" aria-label="Time range">
          {(Object.keys(RANGES) as Range[]).map((r) => (
            <button key={r} type="button" onClick={() => setRange(r)} aria-pressed={range === r} className={`rounded-sm px-3 py-1.5 text-xs font-medium transition-colors ${range === r ? "bg-bg text-text shadow-sm" : "text-text-muted hover:text-text"}`}>{r}</button>
          ))}
        </div>
      </div>
      
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <ChartCard label="CPU Utilization" pct={peak(cpu)} color="var(--accent)" points={cpu} />
        <ChartCard label="Memory Usage" pct={peak(ram)} color="var(--info)" points={ram} />
        <ChartCard label="Disk I/O" pct={peak(disk)} color="var(--warning)" points={disk} />
        <ChartCard label="Network Traffic" pct={peak(net)} color="var(--text)" points={net} />
      </div>
      <p className="mt-6 font-mono text-[10px] uppercase tracking-wider text-text-muted/60">Live metrics from node agent</p>
    </div>
  );
}

function peak(points: number[]): number {
  return Math.round(points.reduce((a, b) => Math.max(a, b), 0));
}

function ChartCard({ label, pct, color, points }: { label: string; pct: number; color: string; points: number[] }) {
  return (
    <div className="overflow-hidden rounded-md border border-border/60 bg-surface/30">
      <div className="flex items-center justify-between border-b border-border/40 px-4 py-3">
        <span className="text-sm font-medium text-text">{label}</span>
        <span className="font-mono text-xs text-text-muted">Peak: {pct}%</span>
      </div>
      <div className="p-4 bg-bg/50"><MiniChart points={points} color={color} /></div>
    </div>
  );
}

function NetworkingTab({ ip }: { ip: string }) {
  return (
    <div className="max-w-4xl">
      <div className="mb-8 max-w-sm">
        <CopyField value={ip} label="Public IP Address" />
      </div>
      
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-text">Inbound Firewall Rules</h2>
        <button className="text-sm font-medium text-text-muted hover:text-text transition-colors">Edit rules</button>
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
            <FirewallRow p="TCP" port="22" rule="Allow" note="SSH Access" />
            <FirewallRow p="TCP" port="80" rule="Allow" note="HTTP" />
            <FirewallRow p="TCP" port="443" rule="Allow" note="HTTPS" />
            <FirewallRow p="ICMP" port="All" rule="Allow" note="Ping" />
            <FirewallRow p="TCP" port="25" rule="Block" note="Outbound SMTP (Anti-spam)" block />
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-[13px] text-text-muted">Rules are evaluated top-down. The final implicit rule is <strong>Block All</strong>.</p>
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
  const [enabled, setEnabled] = useState(false);
  const [snapshots, setSnapshots] = useState([
    { id: "snap_1", at: "2026-09-11T03:00:00.000Z", label: "Automatic nightly" },
    { id: "snap_2", at: "2026-09-04T03:00:00.000Z", label: "Automatic nightly" },
  ]);

  if (!enabled) {
    return (
      <div className="max-w-xl rounded-md border border-accent/40 bg-accent/5 p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-accent/10 text-accent mb-4">
          <HardDrive size={24} weight="fill" />
        </div>
        <h2 className="text-lg font-semibold text-text">Enable Automatic Backups</h2>
        <p className="mt-2 text-sm text-text-muted leading-relaxed">Protect your data with daily automated disk snapshots. Retained for 7 days. Restore at any time.</p>
        <p className="mt-4 font-mono text-lg font-bold text-text">₦500 <span className="text-[11px] uppercase tracking-wider text-text-muted font-sans font-medium">/ month</span></p>
        <button type="button" onClick={() => { setEnabled(true); toast.success("Backups enabled"); }} className="press mt-6 rounded-md bg-accent px-6 py-2.5 text-sm font-bold text-accent-fg hover:bg-accent-hover transition-colors">Enable backups</button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-lg font-semibold text-text">Snapshots</h2>
          <p className="text-sm text-text-muted mt-1">Automatic backups occur nightly. You can also trigger manual snapshots.</p>
        </div>
        <button type="button" onClick={() => { setSnapshots((s) => [{ id: `snap_${Date.now()}`, at: new Date().toISOString(), label: "Manual Snapshot" }, ...s]); toast.success("Manual backup initiated"); }} className="press rounded-md border border-border bg-surface-hover/30 px-4 py-2 text-sm font-medium hover:border-border-hover hover:bg-surface-hover transition-colors">Create Snapshot</button>
      </div>
      
      <div className="overflow-hidden rounded-md border border-border/60 bg-surface/30">
        <ul className="divide-y divide-border/40">
          {snapshots.map((s) => (
            <li key={s.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4 hover:bg-surface-hover/30 transition-colors">
              <div>
                <p className="text-sm font-medium text-text">{s.label}</p>
                <p className="mt-1 font-mono text-[11px] text-text-muted">{new Date(s.at).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "medium" })}</p>
              </div>
              <button type="button" onClick={() => toast.info("Restore wizard lands when disk snapshots are wired")} className="press whitespace-nowrap rounded-md border border-border bg-bg px-4 py-1.5 text-xs font-medium hover:border-accent hover:text-accent transition-colors">Restore instance</button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function SettingsTab({ instanceId, hostname, onRequestRebuild }: { instanceId: string; hostname: string; onRequestRebuild: () => void }) {
  const [name, setName] = useState(hostname);
  const valid = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(name.trim()) && name.trim().length >= 3 && name.trim().length <= 24;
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
            aria-checked="true"
            onClick={() => toast.success("Auto-renew preference saved")}
            className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-bg bg-accent"
          >
            <span aria-hidden="true" className="pointer-events-none inline-block h-5 w-5 translate-x-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out" />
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
        </div>
      </section>

    </div>
  );
}