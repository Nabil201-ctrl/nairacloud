"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHead, Pill, inputCls } from "@/components/ui";
import { useAuditLog, exportAuditCsv, formatDateTime } from "@/lib/mock";

const ACTIONS = ["admin.instance", "admin.node", "admin.plan", "admin.payment", "admin.customer", "admin.abuse", "admin.incident", "admin.settings", "admin.login", "abuse.detect", "system"];

export default function AuditLogsPage() {
  const log = useAuditLog();
  const [q, setQ] = useState("");
  const [action, setAction] = useState("all");

  const rows = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return log.filter((e) => (action === "all" || e.action.startsWith(action)) && (!ql || e.actor.toLowerCase().includes(ql) || e.target.toLowerCase().includes(ql) || e.action.toLowerCase().includes(ql)));
  }, [log, q, action]);

  return (
    <div className="space-y-6">
      <PageHead
        title="Audit Logs"
        sub="Who did what, when. Every admin mutation in this console writes a line here."
        actions={
          <button type="button" onClick={() => { exportAuditCsv(); toast.success("Audit log exported as CSV"); }} className="press rounded-md border border-border/60 bg-surface/30 px-4 py-2 text-sm font-semibold hover:border-border-hover hover:bg-surface transition-colors">Export CSV</button>
        }
      />

      <section aria-label="Filters" className="grid gap-3 rounded-xl border border-border bg-[linear-gradient(145deg,var(--surface)_0%,var(--bg)_100%)] p-6 shadow-sm sm:grid-cols-2">
        <div>
          <span className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-text-muted">Search</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="actor, target, or action…" className={inputCls} />
        </div>
        <div>
          <span className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-text-muted">Action type</span>
          <select value={action} onChange={(e) => setAction(e.target.value)} className={inputCls}>
            <option value="all">All</option>
            {ACTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
      </section>

      <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-text-muted">{rows.length} ENTRIES</p>

      <div className="rounded-xl border border-border/60 bg-surface/30 shadow-sm overflow-hidden">
        <ul className="divide-y divide-border/40">
          {rows.map((e) => (
            <li key={e.id} className="flex flex-wrap items-start gap-6 px-6 py-4 transition-colors hover:bg-surface-hover/60">
              <time className="w-28 shrink-0 font-mono text-[11px] text-text-muted pt-0.5">{formatDateTime(e.at)}</time>
              <div className="min-w-0 flex-1">
                <p className="text-sm flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-accent bg-accent/10 px-2 py-0.5 rounded-sm">{e.action}</span>
                  <span className="text-text-muted/60">&rarr;</span>
                  <span className="font-mono text-xs font-semibold text-text">{e.target}</span>
                </p>
                <p className="mt-1.5 text-[11px] text-text-muted uppercase tracking-wider">BY <span className="font-semibold text-text">{e.actor}</span> · FROM {e.ip}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}