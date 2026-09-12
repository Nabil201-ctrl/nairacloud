"use client";

import { useMemo } from "react";
import { PriceTag, StatusDot } from "@nairacloud/ui";
import { MOCK_SPEND_MONTHS, planByName, useMockInstances } from "@/lib/mock";

const max = Math.max(...MOCK_SPEND_MONTHS.map((m) => m.amount));

export default function UsagePage() {
  const instances = useMockInstances();

  const rows = useMemo(
    () =>
      instances.map((i) => {
        const p = planByName(i.plan);
        return { hostname: i.hostname, plan: i.plan, cpu: p?.cpu ?? 0, ramMb: p?.ramMb ?? 0, cost: p?.priceNgn ?? 0, status: i.status, cpuNow: i.usage.cpu };
      }),
    [instances],
  );

  return (
    <section>
      <h1 className="text-2xl font-bold tracking-tight">Usage</h1>
      <p className="mt-1 text-sm text-text-muted">What each instance burns, and what it costs you this month — in naira, always.</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <div className="rounded-md border border-border bg-surface p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold text-text-muted">Spend · last 6 months</h2>
          <div className="mt-6 flex h-40 items-end gap-3">
            {MOCK_SPEND_MONTHS.map((m) => (
              <div key={m.month} className="flex flex-1 flex-col items-center gap-2">
                <div className="flex h-32 w-full items-end">
                  <div className="w-full rounded-t-sm bg-accent/80" style={{ height: `${(m.amount / max) * 100}%`, opacity: 0.55 + (m.amount / max) * 0.45 }} title={`₦${m.amount.toLocaleString()} — ${m.month}`} />
                </div>
                <span className="font-mono text-[11px] text-text-muted">{m.month}</span>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-text-muted">Peak {MOCK_SPEND_MONTHS.reduce((a, b) => (a.amount > b.amount ? a : b)).month} · total <PriceTag amount={MOCK_SPEND_MONTHS.reduce((s, m) => s + m.amount, 0)} /></p>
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
                <tr key={r.hostname} className="transition-colors hover:bg-surface-hover">
                  <td className="px-5 py-3">
                    <p className="font-mono text-xs">{r.hostname}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-text-muted"><StatusDot status={r.status} />{r.cpuNow}% CPU now</p>
                  </td>
                  <td className="px-5 py-3 font-mono text-xs">{r.plan}</td>
                  <td className="px-5 py-3 font-mono text-xs text-text-muted">{r.cpu} vCore · {r.ramMb / 1024}GB RAM</td>
                  <td className="px-5 py-3 text-right font-mono text-sm"><PriceTag amount={r.cost} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}