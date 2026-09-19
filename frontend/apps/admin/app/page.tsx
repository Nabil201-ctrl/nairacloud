"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatNaira } from "@nairacloud/ui";
import { Pill } from "@/components/ui";
import { api } from "@/lib/api";

type OverviewNode = {
  id: string;
  name: string;
  status: string;
  allocatedRamMb?: number;
  totalRamMb?: number;
};
type Incident = { id: string; title: string; status: string; component: string; severity: "low" | "medium" | "high"; createdAt: string; updatedAt: string; summary: string };

function capacityPct(nodes: OverviewNode[]): number | null {
  const total = nodes.reduce((a, n) => a + (n.totalRamMb ?? 0), 0);
  const allocated = nodes.reduce((a, n) => a + (n.allocatedRamMb ?? 0), 0);
  if (total <= 0) return null;
  return Math.round((allocated / total) * 100);
}

function nodeRamPct(n: OverviewNode): number | null {
  if (!n.totalRamMb || n.totalRamMb <= 0) return null;
  return Math.round(((n.allocatedRamMb ?? 0) / n.totalRamMb) * 100);
}

export default function OverviewPage() {
  const [nodes, setNodes] = useState<OverviewNode[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [totalCustomers, setTotalCustomers] = useState(0);
  const [totalInstances, setTotalInstances] = useState(0);
  const [runningInstances, setRunningInstances] = useState(0);
  const [revenue24hNgn, setRevenue24hNgn] = useState(0);

  useEffect(() => {
    const load = async () => {
      try {
        const [overview, inc] = await Promise.all([
          api().get("/v1/admin/overview") as Promise<{ users: number; instances: number; running: number; nodes: OverviewNode[]; revenue24hNgn: number; payments24h: number }>,
          api().get("/v1/admin/incidents") as Promise<Incident[]>,
        ]);
        setNodes(overview.nodes ?? []);
        setTotalCustomers(overview.users ?? 0);
        setTotalInstances(overview.instances ?? 0);
        setRunningInstances(overview.running ?? 0);
        setRevenue24hNgn(overview.revenue24hNgn ?? 0);
        setIncidents(inc ?? []);
      } catch (err) {
        console.error("Failed to load overview", err);
      }
    };
    void load();
  }, []);

  const activeInstances = runningInstances;
  const mrr = revenue24hNgn;
  const capPct = capacityPct(nodes);

  const alerts: { tone: "danger" | "warn"; title: string; at: string; href: string; body: string }[] = [
    ...nodes.filter((n) => n.status !== "ONLINE").map((n) => {
      const ram = nodeRamPct(n);
      return {
        tone: (n.status === "OFFLINE" ? "danger" : "warn") as "danger" | "warn",
        title: `${n.name} is ${n.status.toLowerCase()}`,
        at: "",
        href: `/nodes/${n.id}`,
        body: ram == null
          ? `Status ${n.status}. Capacity not reported.`
          : `RAM allocated ${ram}% (${n.allocatedRamMb ?? 0}/${n.totalRamMb} MB).`,
      };
    }),
    ...incidents.filter((i) => i.status !== "Resolved").map((i) => ({ tone: (i.severity === "high" ? "danger" : "warn") as "danger" | "warn", title: i.title, at: i.updatedAt, href: "/incidents", body: i.summary })),
  ];

  return (
    <div className="space-y-10">
      <div className="flex flex-col gap-2 pb-6 border-b border-border/40">
        <h1 className="text-3xl font-bold tracking-tight text-text">Command Center</h1>
        <p className="text-sm text-text-muted">Global control plane for NairaCloud. All systems running in Nigeria.</p>
      </div>

      <section aria-label="Key metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-[linear-gradient(145deg,var(--surface)_0%,var(--bg)_100%)] p-6 shadow-sm transition-all hover:border-border-hover hover:bg-surface/60">
          <p className="text-sm font-medium text-text-muted mb-2">Total Customers</p>
          <p className="font-mono text-3xl font-bold text-text">{totalCustomers}</p>
          <p className="text-[11px] font-semibold tracking-wide uppercase text-accent mt-2">{totalCustomers} ACTIVE</p>
        </div>

        <div className="rounded-xl border border-border bg-[linear-gradient(145deg,var(--surface)_0%,var(--bg)_100%)] p-6 shadow-sm transition-all hover:border-border-hover hover:bg-surface/60">
          <p className="text-sm font-medium text-text-muted mb-2">Active Instances</p>
          <p className="font-mono text-3xl font-bold text-text">{activeInstances}</p>
          <p className="text-[11px] font-semibold tracking-wide uppercase text-info mt-2">OUT OF {totalInstances} TOTAL</p>
        </div>

        <div className="rounded-xl border border-border bg-[linear-gradient(145deg,var(--surface)_0%,var(--bg)_100%)] p-6 shadow-sm transition-all hover:border-border-hover hover:bg-surface/60">
          <p className="text-sm font-medium text-text-muted mb-2">Monthly Run Rate</p>
          <p className="font-mono text-3xl font-bold text-text">{formatNaira(mrr)}</p>
          <p className="text-[11px] font-semibold tracking-wide uppercase text-success mt-2">RECURRING REVENUE</p>
        </div>

        <div className={`rounded-xl border ${capPct != null && capPct >= 85 ? "border-danger/50 bg-danger/5" : capPct != null && capPct >= 75 ? "border-warning/50 bg-warning/5" : "border-border bg-[linear-gradient(145deg,var(--surface)_0%,var(--bg)_100%)]"} p-6 shadow-sm transition-all hover:border-border-hover`}>
          <p className="text-sm font-medium text-text-muted mb-2">Network Capacity</p>
          <p className="font-mono text-3xl font-bold text-text">{capPct == null ? "—" : `${capPct}%`}</p>
          <p className={`text-[11px] font-semibold tracking-wide uppercase mt-2 ${capPct != null && capPct >= 85 ? "text-danger" : capPct != null && capPct >= 75 ? "text-warning" : "text-text-muted"}`}>
            {capPct == null ? "Not reported" : capPct >= 75 ? "Approaching limit" : "Room to scale"}
          </p>
        </div>
      </section>

      <div className="grid gap-8 lg:grid-cols-3">
        {/* Left Column: Alerts & Incidents */}
        <div className="lg:col-span-2 space-y-8">
          <section aria-label="Live alerts" className="rounded-xl border border-border bg-surface/30 shadow-sm overflow-hidden">
            <div className="flex items-center justify-between border-b border-border/40 p-5 bg-surface/40">
              <h2 className="font-semibold text-text">System Alerts</h2>
              <Link href="/incidents" className="text-xs font-medium text-accent hover:text-accent-hover transition-colors">View all &rarr;</Link>
            </div>
            <div className="p-5 space-y-3">
              {alerts.length === 0 && (
                <div className="rounded-lg border border-border border-dashed p-8 text-center">
                  <p className="text-sm text-text-muted">All systems operational. Quiet night.</p>
                </div>
              )}
              {alerts.map((a, i) => (
                <Link key={i} href={a.href} className="flex gap-4 rounded-lg border border-border/60 bg-bg p-4 transition-colors hover:bg-surface-hover/50">
                  <div className="mt-1 flex-shrink-0">
                    <Pill tone={a.tone}>{a.tone === "danger" ? "urgent" : "watch"}</Pill>
                  </div>
                  <div>
                    <h3 className="font-semibold text-text">{a.title}</h3>
                    <p className="mt-1 text-sm text-text-muted leading-relaxed">{a.body}</p>
                    {a.at && <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-text-muted/60">{a.at}</p>}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        </div>

        {/* Right Column: Nodes & Health */}
        <div className="space-y-8">
          <section className="rounded-xl border border-border bg-surface/30 shadow-sm overflow-hidden">
            <div className="border-b border-border/40 p-5 bg-surface/40">
              <h2 className="font-semibold text-text">Physical Nodes</h2>
            </div>
            <div className="p-5 space-y-3">
              {nodes.map((n) => {
                const ram = nodeRamPct(n);
                return (
                  <Link key={n.id} href={`/nodes/${n.id}`} className="block rounded-lg border border-border/60 bg-bg p-4 transition-colors hover:border-border-hover hover:bg-surface-hover/30">
                    <div className="flex items-center justify-between mb-3">
                      <p className="font-mono text-sm font-bold text-text">{n.name}</p>
                      <Pill tone={n.status === "ONLINE" ? "accent" : n.status === "DEGRADED" ? "warn" : n.status === "OFFLINE" ? "danger" : "muted"}>{n.status}</Pill>
                    </div>
                    <div className="space-y-1.5 font-mono text-[11px] text-text-muted">
                      <div className="flex justify-between">
                        <span className="text-text-muted/70">RAM allocated</span>
                        <span>{ram == null ? "—" : `${ram}%`}</span>
                      </div>
                      <div className="flex justify-between pt-1 mt-1 border-t border-border/40">
                        <span className="text-text-muted/70">Allocated</span>
                        <span className="font-bold text-text">{n.allocatedRamMb ?? 0} / {n.totalRamMb ?? "—"} MB</span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
