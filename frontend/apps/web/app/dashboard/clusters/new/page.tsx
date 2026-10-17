"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Package, ArrowRight, CheckCircle, Warning, Clock, HardDrives, Terminal } from "@phosphor-icons/react";
import { formatUsd } from "@nairacloud/ui";
import { api } from "@/lib/api";
import { PageHeader, PrimaryButton } from "@/components/dashboard";

type App = {
  id: string;
  slug: string;
  name: string;
  category: string;
  icon?: string | null;
  description?: string | null;
  minRam: number;
  recommendedRam: number;
  minDisk: number;
  defaultPort: number;
  status: string;
};

type Plan = {
  id: string;
  slug: string;
  name: string;
  description?: string | null;
  cpu: number;
  ramMb: number;
  storageGb: number;
  priceNgn: number;
  status: string;
};

type Recommendation = {
  ok: boolean;
  reason?: string;
  recommendedPlanId?: string;
  warning?: string;
  /** Groq-written one-line nudge; absent when the model is unavailable. */
  advice?: string;
  expected?: Record<string, unknown>;
};

export default function NewClusterPage() {
  const router = useRouter();
  const [apps, setApps] = useState<App[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [selectedAppId, setSelectedAppId] = useState<string>("");
  const [selectedPlanId, setSelectedPlanId] = useState<string>("");
  const [rec, setRec] = useState<Recommendation | null>(null);
  const [loading, setLoading] = useState(true);
  const [deploying, setDeploying] = useState(false);

  const loadData = async () => {
    try {
      const [a, p] = await Promise.all([
        api().get("/v1/clusters/apps"),
        api().get("/v1/plans"),
      ]);
      const activeApps = (a as App[]).filter((app) => app.status === "ACTIVE");
      const activePlans = (p as Plan[]).filter((pl) => pl.status === "ACTIVE");
      setApps(activeApps);
      setPlans(activePlans);
      if (activeApps.length > 0 && activePlans.length > 0) {
        // Preselect from ?app=<slug> (and ?plan=<id>) when arriving from the deploy wizard.
        const params =
          typeof window !== "undefined"
            ? new URLSearchParams(window.location.search)
            : new URLSearchParams();
        const wantedSlug = params.get("app");
        const wantedPlanId = params.get("plan");
        const first = (wantedSlug && activeApps.find((app) => app.slug === wantedSlug)) || activeApps[0]!;
        const plan =
          (wantedPlanId && activePlans.find((pl) => pl.id === wantedPlanId)) || activePlans[0]!;
        setSelectedAppId(first.id);
        setSelectedPlanId(plan.id);
        void checkRec(first.id, plan.id);
      }
    } catch (err) {
      toast.error("Failed to load marketplace");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const checkRec = async (appId: string, planId: string) => {
    if (!planId) return;
    try {
      const r = await api().get(`/v1/clusters/recommend?appId=${appId}&planId=${planId}`);
      setRec(r as Recommendation);
    } catch (err: any) {
      setRec(err?.response?.data ?? { ok: false, reason: "Recommendation check failed" });
    }
  };

  const handleAppChange = (id: string) => {
    setSelectedAppId(id);
    const plan = plans.find((p) => p.id === selectedPlanId);
    if (plan) void checkRec(id, plan.id);
  };

  const handlePlanChange = (id: string) => {
    setSelectedPlanId(id);
    const app = apps.find((a) => a.id === selectedAppId);
    const plan = plans.find((p) => p.id === id);
    if (app && plan) void checkRec(app.id, plan.id);
  };

  const deploy = async () => {
    if (!selectedAppId || !selectedPlanId) return;
    setDeploying(true);
    try {
      await api().post("/v1/clusters", {
        appId: selectedAppId,
        planId: selectedPlanId,
      });
      toast.success("Cluster is being provisioned");
      router.push("/dashboard/clusters");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Deploy failed");
    } finally {
      setDeploying(false);
    }
  };

  if (loading) {
    return (
      <div className="py-10 md:px-6 lg:px-8 lg:py-12">
        <PageHeader title="New Cluster" description="Choose an app and plan" />
        <div className="grid gap-4 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="rounded-xl border border-border-faint bg-main/40 p-6 animate-pulse">
              <div className="h-10 w-10 rounded-lg bg-border-faint mb-3" />
              <div className="h-3 w-2/3 bg-border-faint rounded mb-2" />
              <div className="h-2 w-1/2 bg-border-faint rounded" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const app = apps.find((a) => a.id === selectedAppId);
  const plan = plans.find((p) => p.id === selectedPlanId);
  const canDeploy = rec?.ok ?? false;
  // When the app needs a bigger box, offer the smallest plan that keeps it fast.
  const suggestedPlan =
    rec?.recommendedPlanId && rec.recommendedPlanId !== selectedPlanId
      ? plans.find((p) => p.id === rec.recommendedPlanId)
      : undefined;
  const tight = rec?.ok === true && !!rec.warning;

  return (
    <div className="py-10 md:px-6 lg:px-8 lg:py-12">
      <PageHeader title="New Cluster" description="Deploy an open-source app in one click. Billed monthly in USD." />

      <div className="grid gap-6 lg:grid-cols-[1fr_320px] lg:items-start">
        <div className="space-y-6">
          <section className="rounded-xl border border-border-faint bg-main p-6 elev-1">
            <div className="flex items-center gap-3 mb-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-main/30 border border-border-faint">
                {app?.icon ? (
                  <img
                    src={app.icon}
                    alt={`${app.name} logo`}
                    className="h-6 w-6 object-contain"
                  />
                ) : (
                  categoryIcon(app?.category ?? "")
                )}
              </div>
              <div>
                <Pill tone="muted">{app?.category}</Pill>
                <h2 className="font-bold text-text">{app?.name}</h2>
              </div>
            </div>
            <p className="text-text-secondary leading-relaxed">{app?.description ?? "No description available."}</p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <StatRow label="Minimum RAM" value={`${app?.minRam ?? 0 / 1024} GB`} icon={<HardDrives size={14} />} />
              <StatRow label="Recommended RAM" value={`${app?.recommendedRam ?? 0 / 1024} GB`} icon={<Clock size={14} />} />
              <StatRow label="Disk" value={`${app?.minDisk ?? 0} GB`} icon={<HardDrives size={14} />} />
              <StatRow label="Port" value={String(app?.defaultPort ?? 0)} icon={<Terminal size={14} />} />
            </div>
          </section>
        </div>

        <aside className="space-y-6">
          <section className="rounded-xl border border-border-faint bg-main p-6 elev-1">
            <h3 className="font-semibold text-text mb-4">Choose a plan</h3>
            <div className="space-y-3">
              {plans.map((p) => {
                const isSelected = p.id === selectedPlanId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handlePlanChange(p.id)}
                    className={`flex items-start justify-between gap-3 rounded-xl border p-3 transition-colors ${
                      isSelected
                        ? "border-accent bg-accent/5"
                        : "border-border-faint bg-main hover:border-border-hover hover:bg-main/50"
                    }`}
                  >
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-mono text-sm font-bold text-text">{p.name}</span>
                        {isSelected && <CheckCircle size={12} className="text-accent" />}
                      </div>
                      <p className="text-[11px] text-text-secondary">{p.description ?? ""}</p>
                      <p className="mt-1 font-mono text-[11px] text-text-secondary">
                        {p.cpu} vCPU · {p.ramMb / 1024} GB RAM · {p.storageGb} GB disk
                      </p>
                    </div>
                    <span className="font-mono text-sm font-bold tabular-nums text-text">
                      {formatUsd(p.priceNgn)}/mo
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {rec && (
            <section className={`rounded-xl border p-5 ${
              rec.ok
                ? tight
                  ? "border-warning/40 bg-warning/5"
                  : "border-accent/40 bg-accent/5"
                : "border-warning/40 bg-warning/5"
            }`}>
              <div className="flex items-start gap-3 mb-3">
                {rec.ok && !tight ? (
                  <CheckCircle size={16} className="text-accent shrink-0" />
                ) : (
                  <Warning size={16} className="text-warning shrink-0" />
                )}
                <div>
                  <p className={rec.ok && !tight ? "font-semibold text-text" : "font-semibold text-warning"}>
                    {rec.ok ? (tight ? "Works — but may feel slow" : "Plan fits this app") : "Plan too small"}
                  </p>
                  <p className="mt-0.5 text-sm text-text-secondary">
                    {rec.advice ?? rec.reason ?? rec.warning ?? "Your plan meets the requirements."}
                  </p>
                  {rec.advice && (rec.reason || rec.warning) && (
                    <p className="mt-1 text-[11px] text-text-muted">{rec.reason ?? rec.warning}</p>
                  )}
                </div>
              </div>
              {suggestedPlan && (
                <button
                  type="button"
                  onClick={() => handlePlanChange(suggestedPlan.id)}
                  className="mt-1 flex w-full items-center justify-between gap-3 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2.5 text-left text-sm transition-colors hover:bg-warning/15"
                >
                  <span className="flex items-center gap-2 text-text">
                    <ArrowRight size={14} weight="bold" className="text-warning shrink-0" />
                    Switch to {suggestedPlan.name} · {suggestedPlan.ramMb / 1024} GB RAM
                  </span>
                  <span className="font-mono text-[12px] font-bold tabular-nums text-text">
                    {formatUsd(suggestedPlan.priceNgn)}/mo
                  </span>
                </button>
              )}
              {rec.expected && (
                <div className="mt-4 pt-4 border-t border-border-faint">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-text-secondary">Expected Performance</p>
                  <div className="mt-2 space-y-1 text-sm font-mono text-text-secondary">
                    {Object.entries(rec.expected as Record<string, string>).map(([k, v]) => (
                      <div key={k} className="flex justify-between">
                        <span>{k}</span>
                        <span>{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          <button
            type="button"
            onClick={deploy}
            disabled={deploying || !canDeploy || !plan}
            className={`w-full press rounded-xl px-4 py-3 font-bold text-sm uppercase tracking-wider transition-colors ${
              canDeploy && plan
                ? "bg-white px-3.5 text-black hover:bg-white/90"
                : "bg-main/40 border border-surface text-text-secondary cursor-not-allowed"
            }`}
          >
            {deploying ? "Provisioning…" : canDeploy ? `Deploy ${app?.name}` : "Choose a larger plan"}
          </button>
          {!canDeploy && plan && app && (
            <p className="text-[11px] text-text-secondary text-center mt-3">
              {plan.ramMb / 1024} GB RAM is below {app.minRam / 1024} GB minimum for {app.name}.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}

function categoryIcon(cat: string) {
  switch (cat) {
    case "support": return <Package size={18} weight="bold" />;
    case "dev-tool": return <Terminal size={18} weight="bold" />;
    case "ai": return <Package size={18} weight="bold" />;
    case "website": return <HardDrives size={18} weight="bold" />;
    default: return <Package size={18} weight="bold" />;
  }
}

function StatRow({ label, value, icon }: { label: string; value: string; icon: JSX.Element }) {
  return (
    <div className="flex items-center gap-2">
      {icon}
      <div className="flex flex-col">
        <span className="text-[11px] font-bold uppercase tracking-wider text-text-secondary">{label}</span>
        <span className="font-mono text-sm text-text">{value}</span>
      </div>
    </div>
  );
}

function Pill({ tone = "muted", children }: { tone?: "muted" | "accent" | "info"; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${
      tone === "accent"
        ? "border-accent/40 bg-accent/10 text-accent"
        : tone === "info"
          ? "border-info/40 bg-info/10 text-info"
          : "border-surface bg-main/30 text-text-secondary"
    }`}>
      {children}
    </span>
  );
}
