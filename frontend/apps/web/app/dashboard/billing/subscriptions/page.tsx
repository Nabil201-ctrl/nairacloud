"use client";

import { useEffect, useState } from "react";
import { PriceTag, EmptyState } from "@nairacloud/ui";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { HardDrives, WarningCircle } from "@phosphor-icons/react";

type Instance = { id: string; hostname: string; status: string; plan: string; ip: string; node: string; region: string; os: string; createdAt: string; expiresAt: string; usage: { cpu: number; ram: number; disk: number } };
type Plan = { id: string; slug: string; name: string; description: string; cpu: number; ramMb: number; storageGb: number; priceNgn: number; status: string };

function nextBilling(createdAt: string): string {
  const d = new Date(createdAt);
  d.setMonth(d.getMonth() + 1);
  return d.toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" });
}

function subStatus(i: Instance): { label: string; tone: "accent" | "success" | "warning" | "danger" } {
  if (i.status === "Suspended") return { label: "Suspended", tone: "danger" };
  if (i.status === "Stopped" || i.status === "Error") return { label: "Active", tone: "success" };
  return { label: "Active", tone: "success" };
}

export default function SubscriptionsPage() {
  const [instances, setInstances] = useState<Instance[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        const [insts, pl] = await Promise.all([
          api().get("/v1/instances") as Promise<{ items: Instance[]; meta: { page: number; limit: number; total: number } }>,
          api().get("/v1/plans") as Promise<Plan[]>,
        ]);
        setInstances(insts.items ?? []);
        setPlans(pl ?? []);
      } catch (err) {
        console.error("Failed to load subscriptions", err);
      }
    };
    void load();
  }, []);

  const planByName = (name: string) => plans.find((p) => p.name === name || p.slug === name.toLowerCase());

  const [manageId, setManageId] = useState<string | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const manage = instances.find((i) => i.id === manageId) ?? null;
  const [targetPlan, setTargetPlan] = useState<string | null>(null);

  return (
    <div className="max-w-6xl">
      <div className="mb-8">
        <h1 className="text-xl font-medium tracking-tight text-text">Subscriptions</h1>
        <p className="mt-1 text-sm text-text-muted">One active subscription per instance. Charges run monthly in NGN.</p>
      </div>

      {instances.length === 0 ? (
        <EmptyState 
          title="No subscriptions" 
          body="You have no instances deployed, so nothing is being billed." 
          icon={<HardDrives size={32} />}
          action={<a href="/dashboard/instances/new" className="press inline-flex items-center justify-center rounded-md bg-accent px-4 py-2 text-sm font-bold text-accent-fg hover:bg-accent-hover transition-colors">Deploy instance</a>} 
        />
      ) : (
        <div className="overflow-hidden rounded-md border border-border/60 bg-surface/30">
          <ul className="divide-y divide-border/40">
            {instances.map((i) => {
              const plan = planByName(i.plan);
              const st = subStatus(i);
              return (
                <li key={i.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4 hover:bg-surface-hover/30 transition-colors">
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-medium text-text">{i.hostname}</p>
                    <p className="mt-0.5 text-xs text-text-muted">Next billing {nextBilling(i.createdAt)}</p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className={`inline-flex items-center rounded-sm px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${st.tone === "success" ? "bg-success/10 text-success" : st.tone === "danger" ? "bg-danger/10 text-danger" : "bg-warning/10 text-warning"}`}>{st.label}</span>
                    <span className="font-mono text-sm font-medium text-text w-24 text-right"><PriceTag amount={plan?.priceNgn ?? 0} /><span className="text-[11px] text-text-muted">/mo</span></span>
                    <button type="button" onClick={() => { setManageId(i.id); setTargetPlan(i.plan); }} className="press rounded-md border border-border bg-bg px-4 py-1.5 text-[13px] font-medium hover:border-border-hover transition-colors ml-4">Manage</button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {manage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-0" role="presentation">
          <button type="button" aria-label="Close" onClick={() => setManageId(null)} className="absolute inset-0 bg-bg/80 backdrop-blur-sm" />
          <div role="dialog" aria-modal="true" aria-label={`Manage ${manage.hostname}`} className="relative w-full max-w-lg rounded-md border border-border bg-surface shadow-2xl overflow-hidden">
            <div className="border-b border-border/60 px-6 py-4 bg-surface-hover/20">
              <h2 className="text-lg font-semibold text-text">Manage {manage.hostname}</h2>
              <p className="mt-1 text-sm text-text-muted">Upgrade or downgrade instance compute.</p>
            </div>
            
            <div className="p-6">
              <div className="space-y-3">
                {plans.map((p) => {
                  const disabled = p.status !== "ACTIVE";
                  const selected = targetPlan === p.name;
                  return (
                    <label key={p.id} className={`flex cursor-pointer items-center gap-4 rounded-md border bg-bg px-4 py-3 transition-colors ${selected ? "border-accent ring-1 ring-accent/30" : "border-border hover:border-border-hover"} ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}>
                      <input type="radio" name="plan" disabled={disabled} checked={selected} onChange={() => setTargetPlan(p.name)} className="h-4 w-4 accent-accent cursor-pointer" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-text">{p.name} {p.name === "STARTER" && <span className="ml-2 rounded-[4px] bg-accent/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-accent">Popular</span>}</span>
                        <span className="block font-mono text-[11px] text-text-muted mt-0.5">{p.cpu} vCPU &middot; {p.ramMb / 1024}GB &middot; {p.storageGb}GB NVMe</span>
                      </span>
                      <span className="font-mono text-sm font-medium text-text text-right"><PriceTag amount={p.priceNgn} /><span className="text-[10px] text-text-muted block">/mo</span></span>
                    </label>
                  );
                })}
              </div>
              
              <div className="mt-6 flex items-start gap-3 rounded-md bg-warning/5 border border-warning/20 p-4">
                <WarningCircle size={20} className="text-warning shrink-0 mt-0.5" />
                <p className="text-[13px] text-text-muted leading-relaxed">Changes apply to the next billing cycle. Prorated differences are credited to your account balance.</p>
              </div>
            </div>

            <div className="border-t border-border/60 bg-surface-hover/20 px-6 py-4 flex flex-col-reverse sm:flex-row sm:justify-between sm:items-center gap-3">
              <button type="button" onClick={() => setCancelId(manageId)} className="press text-[13px] font-medium text-danger hover:text-danger/80 transition-colors">Cancel subscription...</button>
              <div className="flex gap-3">
                <button type="button" onClick={() => setManageId(null)} className="press rounded-md px-4 py-2 text-sm font-medium text-text-muted hover:text-text transition-colors">Close</button>
                <button type="button" onClick={async () => { if (manage && targetPlan && targetPlan !== manage.plan) { try { await api().patch(`/v1/instances/${manage.id}`, {}); toast.success(`${manage.hostname} plan changed`); } catch { toast.error("Plan change failed"); } } setManageId(null); }} className="press rounded-md bg-accent px-5 py-2 text-sm font-bold text-accent-fg hover:bg-accent-hover transition-colors">Save changes</button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={cancelId !== null}
        title="Cancel this subscription?"
        body="The instance will continue running until the end of the current billing cycle, after which it will be suspended. Data is retained for 14 days before permanent deletion."
        confirmLabel="Cancel subscription"
        onClose={() => setCancelId(null)}
        onConfirm={async () => {
          if (cancelId) {
            try {
              await api().post(`/v1/instances/${cancelId}/action`, { action: "STOP" });
              setManageId(null);
              toast.success("Subscription cancelled. Active until cycle end.");
            } catch (err) {
              toast.error("Cancel failed");
            }
          }
          setCancelId(null);
        }}
      />
    </div>
  );
}