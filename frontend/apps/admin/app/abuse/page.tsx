"use client";

import Link from "next/link";
import { toast } from "sonner";
import { PageHead, Pill } from "@/components/ui";
import { useAbuseFlags, useCustomers, setAbuseStatus, formatDateTime, type AbuseFlag, type AbuseStatus } from "@/lib/mock";

const SEV_TONE: Record<AbuseFlag["severity"], "danger" | "warn" | "muted"> = { high: "danger", medium: "warn", low: "muted" };
const STATUS_TONE: Record<AbuseStatus, "danger" | "muted" | "warn"> = { open: "danger", suspended: "warn", reviewed: "muted" };

export default function AbusePage() {
  const flags = useAbuseFlags();
  const customers = useCustomers();
  const ownerName = (id: string) => customers.find((c) => c.id === id)?.name ?? id;

  const act = (f: AbuseFlag, status: AbuseStatus, msg: string) => {
    setAbuseStatus(f.id, status);
    toast.success(`Flag ${status === "suspended" ? "suspended" : status === "reviewed" ? "dismissed" : "escalated"}: ${f.targetLabel}`, { description: msg });
  };

  return (
    <div className="space-y-6">
      <PageHead title="Abuse queue" sub="What automated detection flagged. Confirm before suspending — false positives get an engineer reply." />

      <div className="space-y-3">
        {flags.map((f) => {
          const isOpen = f.status === "open";
          return (
            <article key={f.id} className="rounded-xl border border-border bg-[linear-gradient(145deg,var(--surface)_0%,var(--bg)_100%)] p-6 shadow-sm transition-all hover:border-border-hover">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/40 pb-4 mb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-text-muted bg-surface-hover px-2 py-0.5 rounded-full">{f.kind}</span>
                    <h2 className="font-mono text-base font-bold text-text">{f.targetLabel}</h2>
                    <Link href={`/customers/${f.customerId}`} className="text-xs font-semibold text-text-muted hover:text-accent transition-colors">{ownerName(f.customerId)}</Link>
                  </div>
                  <p className="mt-2 font-mono text-[10px] text-text-muted uppercase tracking-wider">FLAGGED {formatDateTime(f.flaggedAt)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Pill tone={SEV_TONE[f.severity]}>{f.severity}</Pill>
                  <Pill tone={STATUS_TONE[f.status]}>{f.status}</Pill>
                </div>
              </div>

              <blockquote className="border-l-2 border-danger/50 bg-danger/5 pl-4 pr-3 py-3 rounded-r-md font-mono text-xs leading-relaxed text-text/80 mb-4">{f.evidence}</blockquote>

              {isOpen ? (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-border/40">
                  <button type="button" onClick={() => act(f, "suspended", "Target suspended; account review queued.")} className="press rounded-md border border-danger/50 bg-danger/10 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-danger hover:bg-danger/20 transition-colors">Suspend</button>
                  <button type="button" onClick={() => act(f, "open", "Escalated to an engineer for manual review.")} className="press rounded-md border border-warning/50 bg-warning/10 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-warning hover:bg-warning/20 transition-colors">Escalate</button>
                  <button type="button" onClick={() => act(f, "reviewed", "Stored with note; no action taken.")} className="press rounded-md border border-border/60 bg-surface/40 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-text-muted hover:bg-surface hover:text-text transition-colors">Dismiss</button>
                </div>
              ) : (
                <p className="pt-2 font-mono text-[10px] font-bold uppercase tracking-wider text-text-muted">{f.status === "reviewed" ? "Reviewed and filed. Target remains active." : "Suspended. Instance stopped, auth blocked."}</p>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}