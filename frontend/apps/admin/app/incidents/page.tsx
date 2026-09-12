"use client";

import { useState } from "react";
import { toast } from "sonner";
import { PageHead, Pill, Field, inputCls, btnGhost, btnPrimary } from "@/components/ui";
import { Modal } from "@/components/modal";
import { useIncidents, addIncident, resolveIncident, formatDateTime, type IncidentComponent, type IncidentStatus, type AdminIncident } from "@/lib/mock";

const STATUS_TONE: Record<IncidentStatus, "warn" | "info" | "accent"> = { Open: "warn", Investigating: "info", Resolved: "accent" };
const SEV_TONE: Record<AdminIncident["severity"], "danger" | "warn" | "muted"> = { high: "danger", medium: "warn", low: "muted" };

export default function IncidentsPage() {
  const incidents = useIncidents();
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [component, setComponent] = useState<IncidentComponent>("compute");
  const [severity, setSeverity] = useState<AdminIncident["severity"]>("medium");
  const [summary, setSummary] = useState("");

  const create = () => {
    if (!title.trim()) return;
    addIncident(title.trim(), component, severity, summary.trim());
    toast.success("Incident created", { description: `Live on the public status page (${component} · ${severity}).` });
    setCreating(false);
    setTitle("");
    setSummary("");
  };

  return (
    <div className="space-y-6">
      <PageHead
        title="Incidents"
        sub="Internal incidents from provisioning failures, node alerts, and payment webhook gaps. Open ones show on the public status page."
        actions={<button type="button" onClick={() => setCreating(true)} className={btnPrimary}>+ New Incident</button>}
      />

      <div className="space-y-4">
        {incidents.map((i) => (
          <article key={i.id} className="rounded-xl border border-border bg-[linear-gradient(145deg,var(--surface)_0%,var(--bg)_100%)] p-6 shadow-sm transition-all hover:border-border-hover">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/40 pb-4 mb-4">
              <div>
                <h2 className="font-bold text-text text-lg">{i.title}</h2>
                <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-text-muted"><span className="bg-surface-hover px-2 py-0.5 rounded-full font-bold mr-2">{i.component}</span> OPENED {formatDateTime(i.createdAt)}</p>
              </div>
              <div className="flex items-center gap-2">
                <Pill tone={SEV_TONE[i.severity]}>{i.severity}</Pill>
                <Pill tone={STATUS_TONE[i.status]}>{i.status}</Pill>
                {i.status !== "Resolved" && (
                  <button type="button" onClick={() => { resolveIncident(i.id); toast.success(`Resolved: ${i.title}`); }} className="press ml-2 rounded-md border border-accent/50 bg-accent/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-accent hover:bg-accent/20 transition-colors">Resolve</button>
                )}
              </div>
            </div>
            <p className="max-w-3xl text-sm leading-relaxed text-text/90 mb-4">{i.summary}</p>
            <div className="pt-3 border-t border-border/40">
              <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-text-muted">UPDATED {formatDateTime(i.updatedAt)}</p>
            </div>
          </article>
        ))}
      </div>

      <Modal
        open={creating}
        title="New incident"
        onClose={() => setCreating(false)}
        footer={
          <>
            <button type="button" onClick={() => setCreating(false)} className={btnGhost}>Cancel</button>
            <button type="button" onClick={create} disabled={!title.trim()} className={btnPrimary + " disabled:opacity-40"}>Create & publish</button>
          </>
        }
      >
        <Field label="Title">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="node-02 network latency spike" className={inputCls} />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Component">
            <select value={component} onChange={(e) => setComponent(e.target.value as IncidentComponent)} className={inputCls}>
              <option value="control-plane">Control plane</option>
              <option value="api">API</option>
              <option value="payments">Payments</option>
              <option value="compute">Compute</option>
              <option value="networking">Networking</option>
              <option value="dashboard">Dashboard</option>
            </select>
          </Field>
          <Field label="Severity">
            <select value={severity} onChange={(e) => setSeverity(e.target.value as AdminIncident["severity"])} className={inputCls}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </Field>
        </div>
        <Field label="Summary">
          <textarea value={summary} onChange={(e) => setSummary(e.target.value)} rows={3} placeholder="What is happening, who is affected, what is being done." className={inputCls + " resize-y"} />
        </Field>
        <p className="text-xs text-text-muted">Publishing also degrades the matching component on the public status page.</p>
      </Modal>
    </div>
  );
}