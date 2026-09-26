"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { StatusDot, PriceTag, EmptyState } from "@nairacloud/ui";
import { InstanceMenu } from "@/components/instance-menu";
import { Plus, ArrowRight, ShieldCheck, ChartBar, TerminalWindow, Lightning } from "@phosphor-icons/react";
import { api } from "@/lib/api";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";

export function ResourceBar({ label, pct, color = "var(--accent)" }: { label: string; pct: number; color?: string }) {
  const safe = Math.max(0, Math.min(100, Math.round(pct)));
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs text-text-muted">
        <span className="font-medium tracking-tight">{label}</span>
        <span className="font-mono text-[11px]">{safe}%</span>
      </div>
      <div role="progressbar" aria-valuenow={safe} aria-valuemin={0} aria-valuemax={100} aria-label={label} className="h-2 overflow-hidden rounded-full bg-surface-hover">
        <div className="h-full rounded-full transition-all duration-500 ease-out" style={{ width: `${safe}%`, background: color }} />
      </div>
    </div>
  );
}

function UtilizationChart({ data, color }: { data: number[]; color: string }) {
  const chartData = useMemo(() => data.map((value, index) => ({ name: `Sample ${index + 1}`, value })), [data]);
  return (
    <ResponsiveContainer width="100%" height={80}>
      <BarChart data={chartData} layout="vertical" margin={{ top: 5, right: 5, left: 5, bottom: 5 }}>
        <CartesianGrid strokeDasharray="3 3" opacity={0.2} vertical={false} horizontal />
        <XAxis type="number" domain={[0, 100]} tick={false} axisLine={false} />
        <YAxis type="category" dataKey="name" tick={false} axisLine={false} />
        <Tooltip
          contentStyle={{
            background: "var(--surface)",
            border: "1px solid var(--border)",
            borderRadius: "6px",
            color: "var(--text)",
          }}
          label={false}
          formatter={(value: number) => [`${value}%`, "Utilization"]}
        />
        <Bar dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={12}>
          <Cell fill={color} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

type Instance = { id: string; hostname: string; status: string; plan: string; ip: string; node: string; region: string; os: string; createdAt: string; expiresAt: string; usage: { cpu: number; ram: number; disk: number } };
type Plan = { id: string; slug: string; name: string; description: string; cpu: number; ramMb: number; storageGb: number; priceNgn: number; status: string };

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function planNameOf(plan: unknown): string {
  if (typeof plan === "string") return plan;
  if (plan && typeof plan === "object" && "name" in plan && typeof (plan as { name: unknown }).name === "string") {
    return (plan as { name: string }).name;
  }
  return "";
}

function normalizeInstance(raw: Record<string, unknown>): Instance {
  const node = raw.node;
  const usage = raw.usage as Instance["usage"] | undefined;
  return {
    id: String(raw.id ?? ""),
    hostname: String(raw.hostname ?? ""),
    status: String(raw.status ?? ""),
    plan: planNameOf(raw.plan),
    ip: String(raw.ip ?? ""),
    node: typeof node === "string" ? node : String((node as { name?: string } | null)?.name ?? ""),
    region: String(raw.region ?? (node as { region?: string } | null)?.region ?? ""),
    os: String(raw.os ?? raw.image ?? ""),
    createdAt: String(raw.createdAt ?? ""),
    expiresAt: String(raw.expiresAt ?? ""),
    usage: usage ?? { cpu: 0, ram: 0, disk: 0 },
  };
}

function isActiveStatus(status: string): boolean {
  return ["Running", "RUNNING", "Creating", "CREATING", "BOOTING", "RESTARTING", "REBUILDING"].includes(status);
}

export default function OverviewPage() {
  const router = useRouter();
  const [instances, setInstances] = useState<Instance[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [balance, setBalance] = useState(0);
  const [displayName, setDisplayName] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const [insts, wallet, pl, me] = await Promise.all([
          api().get("/v1/instances") as Promise<{ items: Record<string, unknown>[]; meta: { page: number; limit: number; total: number } }>,
          api().get("/v1/billing/wallet") as Promise<{ balance: number; transactions: unknown[] }>,
          api().get("/v1/plans") as Promise<Plan[]>,
          api().get("/v1/auth/me") as Promise<{ name: string | null; email: string }>,
        ]);
        setInstances((insts.items ?? []).map(normalizeInstance));
        setPlans(pl ?? []);
        setBalance(wallet?.balance ?? 0);
        const name = me?.name?.trim() || me?.email?.split("@")[0] || null;
        setDisplayName(name);
      } catch (err) {
        console.error("Failed to load dashboard", err);
      }
    };
    void load();
  }, []);

  const matchPlan = (name: string) =>
    plans.find((p) => p.name === name || p.slug === name.toLowerCase() || p.name.toLowerCase() === name.toLowerCase());

  const running = instances.filter((i) => isActiveStatus(i.status));

  const monthlySpend = useMemo(
    () => running.reduce((sum, i) => sum + (matchPlan(i.plan)?.priceNgn ?? 0), 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- matchPlan closes over plans
    [running, plans],
  );

  const gauges = useMemo(() => {
    if (running.length === 0) return { cpu: 0, ram: 0, disk: 0 };
    const sum = (k: "cpu" | "ram" | "disk") => running.reduce((a, i) => a + i.usage[k], 0) / running.length;
    return { cpu: sum("cpu"), ram: sum("ram"), disk: sum("disk") };
  }, [running]);

  // Generate mock historical data for charts (in production, this would come from an API)
  const historyLength = 12;
  const cpuHistory = useMemo(() => Array.from({ length: historyLength }, () => Math.max(0, gauges.cpu + (Math.random() - 0.5) * 20)), [gauges.cpu]);
  const ramHistory = useMemo(() => Array.from({ length: historyLength }, () => Math.max(0, gauges.ram + (Math.random() - 0.5) * 20)), [gauges.ram]);
  const diskHistory = useMemo(() => Array.from({ length: historyLength }, () => Math.max(0, gauges.disk + (Math.random() - 0.5) * 10)), [gauges.disk]);

  return (
    <div className="max-w-6xl space-y-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text">
            {greeting()}{displayName ? `, ${displayName}.` : "."}
          </h1>
          <p className="mt-1 text-sm text-text-muted">Here is what is happening with your infrastructure today.</p>
        </div>
        <button onClick={() => router.push("/dashboard/instances/new")} className="press flex items-center justify-center gap-2 rounded-md bg-accent px-4 py-2.5 text-sm font-bold text-accent-fg hover:bg-accent-hover transition-colors shadow-[0_0_15px_rgba(0,217,160,0.3)]">
          <Plus size={16} weight="bold" /> Deploy Instance
        </button>
      </div>

      {/* Hero Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-surface/30 p-6 shadow-sm transition-all hover:bg-surface-hover/30">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-medium text-text-muted">Active Instances</h2>
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-accent/10 text-accent">
              <TerminalWindow size={16} weight="fill" />
            </div>
          </div>
          <p className="font-mono text-3xl font-bold text-text">{running.length} <span className="text-sm font-normal text-text-muted">/ {instances.length}</span></p>
        </div>

        <div className="rounded-xl border border-border bg-surface/30 p-6 shadow-sm transition-all hover:bg-surface-hover/30">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-medium text-text-muted">Monthly Run Rate</h2>
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-info/10 text-info">
              <ChartBar size={16} weight="fill" />
            </div>
          </div>
          <p className="font-mono text-3xl font-bold text-text"><PriceTag amount={monthlySpend} /></p>
        </div>

        <div className="relative overflow-hidden rounded-xl border border-accent/20 bg-accent/5 p-6 shadow-sm">
          <div className="absolute right-0 top-0 -mr-6 -mt-6 opacity-10">
            <ShieldCheck size={120} weight="fill" className="text-accent" />
          </div>
          <div className="relative z-10 flex flex-col h-full justify-between">
            <h2 className="text-sm font-medium text-accent">Wallet Balance</h2>
            <div className="mt-4">
              <p className="font-mono text-3xl font-bold text-text"><PriceTag amount={balance} /></p>
              <a href="/dashboard/billing/wallet" className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-accent hover:text-accent-hover">
                Top up balance <ArrowRight size={12} weight="bold" />
              </a>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-3">
        {/* Main List */}
        <div className="lg:col-span-2 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-text">Recent Instances</h2>
            {instances.length > 0 && <a href="/dashboard/instances" className="text-xs font-medium text-text-muted hover:text-text transition-colors">View all instances &rarr;</a>}
          </div>

          {instances.length === 0 ? (
            <EmptyState
              title="No instances deployed"
              body="Get your first cloud server online in minutes."
              action={<button onClick={() => router.push("/dashboard/instances/new")} className="press inline-flex items-center justify-center rounded-md bg-accent px-4 py-2 text-sm font-bold text-accent-fg hover:bg-accent-hover transition-colors">Deploy instance</button>}
            />
          ) : (
            <div className="rounded-xl border border-border bg-surface/30 overflow-hidden shadow-sm">
              <ul className="divide-y divide-border/60">
                {instances.slice(0, 5).map((i) => {
                  const plan = matchPlan(i.plan);
                  return (
                    <li key={i.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-6 py-4 transition-colors hover:bg-surface-hover/40">
                      <div className="flex items-center gap-4 cursor-pointer min-w-0" onClick={() => router.push(`/dashboard/instances/${i.id}`)}>
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-surface">
                          <TerminalWindow size={20} className="text-text-muted" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <p className="font-mono text-sm font-bold text-text truncate hover:text-accent transition-colors">{i.hostname}</p>
                            <StatusDot status={i.status as "Running" | "Stopped" | "Error" | "Suspended" | "Creating" | "Paused"} />
                          </div>
                          <p className="font-mono text-[11px] text-text-muted flex gap-2">
                            <span>{i.plan}</span>
                            <span aria-hidden>&middot;</span>
                            <span>{i.os}</span>
                            <span aria-hidden className="hidden sm:inline">&middot;</span>
                            <span className="hidden sm:inline">{plan ? `${plan.cpu}vCPU` : "—"}</span>
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4 justify-between sm:justify-end">
                        <div className="hidden font-mono text-[11px] text-text-muted lg:block text-right">
                          <p className="text-text">{i.ip || "—"}</p>
                          <p>{i.region || "Nigeria"}</p>
                        </div>
                        <InstanceMenu instance={i} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        {/* Sidebar Widgets */}
        <div className="space-y-6">
          <h2 className="text-sm font-semibold text-text">Compute Utilization</h2>
          <div className="rounded-xl border border-border bg-surface/30 p-6 shadow-sm space-y-6">
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-text-muted">
                <span className="font-medium tracking-tight">CPU Average</span>
                <span className="font-mono text-[11px]">{Math.round(gauges.cpu)}%</span>
              </div>
              <UtilizationChart data={cpuHistory} color="var(--accent)" />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-text-muted">
                <span className="font-medium tracking-tight">RAM Average</span>
                <span className="font-mono text-[11px]">{Math.round(gauges.ram)}%</span>
              </div>
              <UtilizationChart data={ramHistory} color="var(--info)" />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-text-muted">
                <span className="font-medium tracking-tight">Storage Average</span>
                <span className="font-mono text-[11px]">{Math.round(gauges.disk)}%</span>
              </div>
              <UtilizationChart data={diskHistory} color="var(--warning)" />
            </div>
          </div>

          <div className="rounded-xl border border-border bg-[linear-gradient(135deg,var(--surface)_0%,var(--bg)_100%)] p-6 shadow-sm">
            <div className="flex items-center gap-3 mb-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-hover text-text-muted">
                <Lightning size={16} weight="fill" />
              </div>
              <h3 className="font-medium text-text">Monthly run rate</h3>
            </div>
            <p className="text-sm text-text-muted leading-relaxed">
              Active instances are billed at about{" "}
              <strong className="text-text font-mono"><PriceTag amount={monthlySpend} /></strong>
              {" "}per month based on your current plans.
            </p>
            <a href="/dashboard/usage" className="mt-3 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-accent hover:text-accent-hover">
              View usage <ArrowRight size={12} weight="bold" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
