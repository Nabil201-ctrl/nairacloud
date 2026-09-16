"use client";

import { useEffect, useState } from "react";
import { PriceTag, EmptyState } from "@nairacloud/ui";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { HardDrives, WarningCircle } from "@phosphor-icons/react";

type Plan = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  cpu: number;
  ramMb: number;
  storageGb: number;
  priceNgn: number;
  status: string;
};

type Subscription = {
  id: string;
  status: string;
  nextBillingDate: string;
  graceEndsAt: string | null;
  cancelledAt: string | null;
  planId: string;
  plan: Plan;
  instance: { id: string; hostname: string; status: string };
};

function statusTone(status: string): { label: string; tone: "success" | "warning" | "danger" | "muted" } {
  switch (status) {
    case "ACTIVE":
      return { label: "Active", tone: "success" };
    case "GRACE":
      return { label: "Grace", tone: "warning" };
    case "SUSPENDED":
      return { label: "Suspended", tone: "danger" };
    case "CANCELLED":
      return { label: "Cancelled", tone: "muted" };
    default:
      return { label: status, tone: "muted" };
  }
}

function toneClass(tone: "success" | "warning" | "danger" | "muted"): string {
  if (tone === "success") return "bg-success/10 text-success";
  if (tone === "danger") return "bg-danger/10 text-danger";
  if (tone === "warning") return "bg-warning/10 text-warning";
  return "bg-surface text-text-muted";
}

function formatBillingDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" });
}

export default function SubscriptionsPage() {
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [manageId, setManageId] = useState<string | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [targetPlanId, setTargetPlanId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const [list, pl] = await Promise.all([
        api().get("/v1/billing/subscriptions") as Promise<Subscription[]>,
        api().get("/v1/plans") as Promise<Plan[]>,
      ]);
      setSubs(list ?? []);
      setPlans(pl ?? []);
    } catch (err) {
      console.error("Failed to load subscriptions", err);
      toast.error("Could not load subscriptions");
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const manage = subs.find((s) => s.id === manageId) ?? null;

  const savePlanChange = async () => {
    if (!manage || !targetPlanId || targetPlanId === manage.planId) {
      setManageId(null);
      return;
    }
    const currentPrice = manage.plan.priceNgn;
    const next = plans.find((p) => p.id === targetPlanId);
    if (!next) return;
    const action = next.priceNgn >= currentPrice ? "upgrade" : "downgrade";
    setSaving(true);
    try {
      await api().patch(`/v1/billing/subscriptions/${manage.id}`, { action, planId: targetPlanId });
      toast.success(`${manage.instance.hostname} plan changed`);
      setManageId(null);
      await load();
    } catch {
      toast.error("Plan change failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-6xl">
      <div className="mb-8">
        <h1 className="text-xl font-medium tracking-tight text-text">Subscriptions</h1>
        <p className="mt-1 text-sm text-text-muted">One active subscription per instance. Charges run monthly in NGN.</p>
      </div>

      {subs.length === 0 ? (
        <EmptyState
          title="No subscriptions"
          body="You have no billed instances yet."
          icon={<HardDrives size={32} />}
          action={<a href="/dashboard/instances/new" className="press inline-flex items-center justify-center rounded-md bg-accent px-4 py-2 text-sm font-bold text-accent-fg hover:bg-accent-hover transition-colors">Deploy instance</a>}
        />
      ) : (
        <div className="overflow-hidden rounded-md border border-border/60 bg-surface/30">
          <ul className="divide-y divide-border/40">
            {subs.map((s) => {
              const st = statusTone(s.status);
              return (
                <li key={s.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4 hover:bg-surface-hover/30 transition-colors">
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-medium text-text">{s.instance.hostname}</p>
                    <p className="mt-0.5 text-xs text-text-muted">
                      {s.plan.name}
                      {s.status === "CANCELLED"
                        ? s.cancelledAt
                          ? ` · Cancelled ${formatBillingDate(s.cancelledAt)}`
                          : " · Cancelled"
                        : ` · Next billing ${formatBillingDate(s.nextBillingDate)}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className={`inline-flex items-center rounded-sm px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${toneClass(st.tone)}`}>{st.label}</span>
                    <span className="font-mono text-sm font-medium text-text w-24 text-right"><PriceTag amount={s.plan.priceNgn} /><span className="text-[11px] text-text-muted">/mo</span></span>
                    <button
                      type="button"
                      disabled={s.status === "CANCELLED"}
                      onClick={() => { setManageId(s.id); setTargetPlanId(s.planId); }}
                      className="press rounded-md border border-border bg-bg px-4 py-1.5 text-[13px] font-medium hover:border-border-hover transition-colors ml-4 disabled:opacity-50"
                    >
                      Manage
                    </button>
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
          <div role="dialog" aria-modal="true" aria-label={`Manage ${manage.instance.hostname}`} className="relative w-full max-w-lg rounded-md border border-border bg-surface shadow-2xl overflow-hidden">
            <div className="border-b border-border/60 px-6 py-4 bg-surface-hover/20">
              <h2 className="text-lg font-semibold text-text">Manage {manage.instance.hostname}</h2>
              <p className="mt-1 text-sm text-text-muted">Upgrade or downgrade instance compute.</p>
            </div>

            <div className="p-6">
              <div className="space-y-3">
                {plans.map((p) => {
                  const disabled = p.status !== "ACTIVE";
                  const selected = targetPlanId === p.id;
                  return (
                    <label key={p.id} className={`flex cursor-pointer items-center gap-4 rounded-md border bg-bg px-4 py-3 transition-colors ${selected ? "border-accent ring-1 ring-accent/30" : "border-border hover:border-border-hover"} ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}>
                      <input type="radio" name="plan" disabled={disabled} checked={selected} onChange={() => setTargetPlanId(p.id)} className="h-4 w-4 accent-accent cursor-pointer" />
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
                <button type="button" disabled={saving || !targetPlanId || targetPlanId === manage.planId} onClick={() => void savePlanChange()} className="press rounded-md bg-accent px-5 py-2 text-sm font-bold text-accent-fg hover:bg-accent-hover transition-colors disabled:opacity-50">Save changes</button>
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
              await api().patch(`/v1/billing/subscriptions/${cancelId}`, { action: "cancel" });
              setManageId(null);
              toast.success("Subscription cancelled. Active until cycle end.");
              await load();
            } catch {
              toast.error("Cancel failed");
            }
          }
          setCancelId(null);
        }}
      />
    </div>
  );
}
