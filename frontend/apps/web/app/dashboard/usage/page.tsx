"use client";

import { useEffect, useMemo, useState } from "react";
import { PriceTag, StatusDot } from "@nairacloud/ui";
import { api } from "@/lib/api";

type Plan = { id: string; slug: string; name: string; description: string; cpu: number; ramMb: number; storageGb: number; priceNgn: number; status: string };

type UsageRollup = {
  id: string;
  instanceId: string;
  period: string;
  periodStart: string;
  avgCpuPct: number;
  avgRamMb: number;
  avgDiskGb: number;
  avgNetworkMb: number;
  samples: number;
};

type UsageSummary = {
  instanceCount: number;
  last24h: { instanceId: string; _avg: { cpuPct: number | null; ramMb: number | null; diskGb: number | null; networkMb: number | null } }[];
  instances: { id: string; hostname: string; plan: string; status: string }[];
};

function planNameOf(plan: unknown): string {
  if (typeof plan === "string") return plan;
  if (plan && typeof plan === "object" && "name" in plan && typeof (plan as { name: unknown }).name === "string") {
    return (plan as { name: string }).name;
  }
  return "";
}

function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(key: string): string {
  const parts = key.split("-");
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  return new Date(y, m - 1, 1).toLocaleString("en-NG", { month: "short" });
}

export default function UsagePage() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [summary, setSummary] = useState<UsageSummary | null>(null);
  const [history, setHistory] = useState<UsageRollup[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const [pl, sum, hist] = await Promise.all([
          api().get("/v1/plans") as Promise<Plan[]>,
          api().get("/v1/usage/summary") as Promise<UsageSummary>,
          api().get("/v1/usage/history?months=6") as Promise<UsageRollup[]>,
        ]);
        setPlans(pl ?? []);
        setSummary(sum ?? null);
        setHistory(Array.isArray(hist) ? hist : []);
      } catch (err) {
        console.error("Failed to load usage", err);
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  const matchPlan = (name: string) =>
    plans.find((p) => p.name === name || p.slug === name.toLowerCase() || p.name.toLowerCase() === name.toLowerCase());

  const instancePlanPrice = useMemo(() => {
    const map = new Map<string, number>();
    for (const i of summary?.instances ?? []) {
      const planLabel = planNameOf(i.plan) || i.plan;
      map.set(i.id, matchPlan(planLabel)?.priceNgn ?? 0);
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summary, plans]);

  const monthBars = useMemo(() => {
    const now = new Date();
    const keys: string[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      keys.push(monthKey(d));
    }

    const byMonth = new Map<string, Set<string>>();
    for (const key of keys) byMonth.set(key, new Set());

    for (const row of history) {
      const key = monthKey(new Date(row.periodStart));
      if (!byMonth.has(key)) continue;
      byMonth.get(key)!.add(row.instanceId);
    }

    return keys.map((key) => {
      const ids = byMonth.get(key) ?? new Set();
      let spend = 0;
      for (const id of ids) spend += instancePlanPrice.get(id) ?? 0;
      // Current month with no history yet: fall back to live summary run rate
      if (spend === 0 && key === monthKey(now) && (summary?.instances.length ?? 0) > 0) {
        spend = (summary?.instances ?? []).reduce((s, i) => s + (instancePlanPrice.get(i.id) ?? 0), 0);
      }
      return { key, label: monthLabel(key), spend, hasData: ids.size > 0 || (key === monthKey(now) && spend > 0) };
    });
  }, [history, instancePlanPrice, summary]);

  const maxSpend = Math.max(...monthBars.map((b) => b.spend), 1);

  const avgCpuById = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of summary?.last24h ?? []) {
      map.set(row.instanceId, row._avg?.cpuPct ?? 0);
    }
    return map;
  }, [summary]);

  const rows = (summary?.instances ?? []).map((i) => {
    const planLabel = planNameOf(i.plan) || i.plan;
    const p = matchPlan(planLabel);
    return {
      id: i.id,
      hostname: i.hostname,
      plan: planLabel,
      cpu: p?.cpu ?? 0,
      ramMb: p?.ramMb ?? 0,
      cost: p?.priceNgn ?? 0,
      status: i.status,
      cpuNow: Math.round(avgCpuById.get(i.id) ?? 0),
    };
  });

  const totalMonthly = rows.reduce((s, r) => s + r.cost, 0);
  const hasHistorySpend = monthBars.some((b) => b.spend > 0);

  return (
    <section>
      <h1 className="text-2xl font-bold tracking-tight">Usage</h1>
      <p className="mt-1 text-sm text-text-muted">What each instance burns, and what it costs you this month — in naira, always.</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <div className="rounded-md border border-border bg-surface p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold text-text-muted">Spend · last 6 months</h2>
          <div className="mt-6 flex h-40 items-end gap-3">
            {loading ? (
              <p className="text-xs text-text-muted">Loading spend history…</p>
            ) : !hasHistorySpend ? (
              <p className="text-xs text-text-muted">No spend data yet.</p>
            ) : (
              monthBars.map((m) => (
                <div key={m.key} className="flex flex-1 flex-col items-center gap-2">
                  <div className="flex h-32 w-full items-end">
                    <div
                      className="w-full rounded-t-sm bg-accent/80"
                      style={{
                        height: `${Math.max(m.spend > 0 ? 8 : 0, (m.spend / maxSpend) * 100)}%`,
                        opacity: 0.55 + (m.spend / maxSpend) * 0.45,
                      }}
                      title={`₦${m.spend.toLocaleString("en-NG")} — ${m.label}`}
                    />
                  </div>
                  <span className="font-mono text-[11px] text-text-muted">{m.label}</span>
                </div>
              ))
            )}
          </div>
          <p className="mt-4 text-xs text-text-muted">Total monthly cost <PriceTag amount={totalMonthly} /></p>
        </div>

        <div className="rounded-md border border-border bg-surface lg:col-span-3">
          <div className="border-b border-border px-5 py-4">
            <h2 className="text-sm font-semibold">Per instance</h2>
          </div>
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs uppercase tracking-wider text-text-muted">
                <th className="px-5 py-3">Instance</th>
                <th className="px-5 py-3">Plan</th>
                <th className="px-5 py-3">Spec</th>
                <th className="px-5 py-3 text-right">Cost / mo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => (
                <tr key={r.id} className="transition-colors hover:bg-surface-hover">
                  <td className="px-5 py-3">
                    <p className="font-mono text-xs">{r.hostname}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-text-muted"><StatusDot status={r.status as "Running" | "Stopped" | "Error" | "Suspended" | "Creating" | "Paused"} />{r.cpuNow}% CPU (24h avg)</p>
                  </td>
                  <td className="px-5 py-3 font-mono text-xs">{r.plan}</td>
                  <td className="px-5 py-3 font-mono text-xs text-text-muted">{r.cpu} vCore · {r.ramMb / 1024}GB RAM</td>
                  <td className="px-5 py-3 text-right font-mono text-sm"><PriceTag amount={r.cost} /></td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={4} className="px-5 py-8 text-center text-sm text-text-muted">{loading ? "Loading…" : "No instances deployed."}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
