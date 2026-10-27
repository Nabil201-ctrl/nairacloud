"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  ArrowRight,
  CheckCircle,
  Warning,
  Clock,
  HardDrives,
  Terminal,
  Package,
  Globe,
} from "@phosphor-icons/react";
import { formatUsd } from "@nairacloud/ui";
import { PageHead, Pill, inputCls, btnPrimary, btnGhost } from "@/components/ui";
import { api } from "@/lib/api";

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
  expected?: Record<string, unknown>;
};

export default function AppDetailPage() {
  const params = useParams<{ appId: string }>();
  const router = useRouter();
  const [app, setApp] = useState<App | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<string>("");
  const [rec, setRec] = useState<Recommendation | null>(null);
  const [loading, setLoading] = useState(true);
  const [deploying, setDeploying] = useState(false);

  const loadData = async () => {
    if (!params.appId) return;
    try {
      const [a, p] = await Promise.all([
        api().get(`/v1/clusters/apps/${params.appId}`),
        api().get("/v1/admin/plans"),
      ]);
      const appData = a as App;
      setApp(appData);
      const activePlans = (p as Plan[]).filter((pl) => pl.status === "ACTIVE");
      setPlans(activePlans);
      if (activePlans.length > 0) {
        const firstPlan = activePlans[0]!;
        setSelectedPlanId(firstPlan.id);
        void checkRecommendation(appData.slug, firstPlan.slug ?? "");
      }
    } catch (err) {
      toast.error("Failed to load app details");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [params.appId]);

  const checkRecommendation = async (appSlug: string, planSlug: string) => {
    try {
      const r = await api().get(
        `/v1/clusters/recommend?appId=${app?.id}&planId=${planSlug}`
      );
      setRec(r as Recommendation);
    } catch (err: any) {
      // 400 means plan too small - still useful data
      setRec(err?.response?.data ?? { ok: false, reason: "Recommendation check failed" });
    }
  };

  const handlePlanChange = (id: string) => {
    setSelectedPlanId(id);
    const plan = plans.find((p) => p.id === id);
    if (plan && app) void checkRecommendation(app.slug, plan.slug);
  };

  const deployCluster = async () => {
    if (!app || !selectedPlanId) return;
    setDeploying(true);
    try {
      await api().post("/v1/clusters", {
        appId: app.id,
        planId: selectedPlanId,
      });
      toast.success(`Cluster for ${app.name} is being provisioned`, {
        description: "You'll be redirected to your clusters page shortly.",
      });
      router.push("/clusters");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Deploy failed");
    } finally {
      setDeploying(false);
    }
  };

  if (!loading && !app) {
    return (
      <div className="rounded-xl border border-dashed border-border/80 bg-surface/20 px-6 py-14 text-center">
        <Package size={36} className="mb-4 text-text-muted/60" />
        <h3 className="text-base font-semibold text-text">App not found</h3>
        <p className="mt-1 text-sm text-text-muted">The app you requested doesn't exist or isn't active.</p>
        <Link href="/marketplace" className="mt-4 inline-block text-accent hover:underline">
          ← Back to Marketplace
        </Link>
      </div>
    );
  }

  if (loading || !app) {
    return (
      <div className="space-y-6">
        <PageHead title="App" sub="Loading…" />
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="rounded-xl border border-border/70 bg-surface/30 p-6 animate-pulse">
              <div className="h-12 w-12 rounded-lg bg-border/60 mb-4" />
              <div className="h-3 w-3/4 bg-border/60 rounded mb-2" />
              <div className="h-2 w-1/2 bg-border/60 rounded" />
              <div className="mt-4 h-3 w-1/3 bg-border/60 rounded" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const plan = plans.find((p) => p.id === selectedPlanId);
  const canDeploy = rec?.ok ?? false;
  const ramGb = (plan?.ramMb ?? 0) / 1024;

  return (
    <div className="space-y-8">
      <PageHead
        title={app.name}
        sub={app.description ?? "Deploy this open-source app in one click."}
        actions={
          <div className="flex items-center gap-2">
            <Pill
              tone={
                app.category === "dev-tool" ? "info" : app.category === "support" ? "accent" : "muted"
              }
              className="bg-surface border-border/60"
            >
              {app.category}
            </Pill>
          </div>
        }
      />

      <div className="grid gap-8 lg:grid-cols-[1fr_24rem] lg:items-start">
        {/* Left: App details */}
        <div className="space-y-6">
          <section className="rounded-xl border border-border/80 bg-surface p-6 shadow-sm">
            <div className="flex items-start justify-between gap-4 mb-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-surface border border-border/80 shadow-inner">
                {app.icon ? (
                  <img
                    src={app.icon}
                    alt={`${app.name} logo`}
                    className="h-8 w-8 object-contain"
                  />
                ) : (
                  categoryIcon(app.category)
                )}
              </div>
              <div className="flex flex-col">
                <Pill tone="muted">{app.category}</Pill>
                <span className="text-xs text-text-muted/70 mt-1">
                  {app.minRam / 1024} GB min RAM · {app.minDisk} GB disk · Port {app.defaultPort}
                </span>
              </div>
            </div>
            <h2 className="text-lg font-bold text-text">{app.name}</h2>
            <p className="mt-2 text-text-muted leading-relaxed">
              {app.description ?? "No description available."}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-4">
              <div className="rounded-lg border border-border bg-surface/40 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Minimum RAM</p>
                <p className="text-sm font-mono text-text">{app.minRam / 1024} GB</p>
              </div>
              <div className="rounded-lg border border-border bg-surface/40 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Recommended RAM</p>
                <p className="text-sm font-mono text-text">{app.recommendedRam / 1024} GB</p>
              </div>
              <div className="rounded-lg border border-border bg-surface/40 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Disk</p>
                <p className="text-sm font-mono text-text">{app.minDisk} GB</p>
              </div>
              <div className="rounded-lg border border-border bg-surface/40 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Default Port</p>
                <p className="text-sm font-mono text-text">{app.defaultPort}</p>
              </div>
            </div>
          </section>
        </div>

        {/* Right: Plan selection + deploy */}
        <div className="space-y-6">
          <section className="rounded-xl border border-border/80 bg-surface p-6 shadow-sm">
            <h3 className="mb-4 font-semibold text-text">Choose a plan</h3>
            <div className="space-y-3">
              {plans.map((p) => {
                const isSelected = p.id === selectedPlanId;
                const fits = rec?.ok ?? false;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handlePlanChange(p.id)}
                    className={`press flex items-start justify-between gap-3 rounded-xl border p-4 transition-colors ${
                      isSelected
                        ? "border-accent bg-accent/5"
                        : "border-border/70 bg-surface/40 hover:border-border-hover hover:bg-surface"
                    }`}
                  >
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <p className="font-mono text-sm font-bold text-text">{p.name}</p>
                        {isSelected && <CheckCircle size={12} className="text-accent" />}
                      </div>
                      <p className="text-[11px] text-text-muted">{p.description ?? ""}</p>
                      <p className="mt-1 font-mono text-[11px] text-text-muted">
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

          {/* Recommendation card */}
          {rec && (
            <section
              className={`rounded-xl border p-5 shadow-sm ${
                rec.ok ? "border-accent/40 bg-accent/5" : "border-warning/40 bg-warning/5"
              }`}
            >
              <div className="flex items-start gap-3 mb-3">
                {rec.ok ? (
                  <CheckCircle size={16} className="text-accent shrink-0" />
                ) : (
                  <Warning size={16} className="text-warning shrink-0" />
                )}
                <div>
                  {rec.ok ? (
                    <p className="font-semibold text-text">Plan fits this app</p>
                  ) : (
                    <p className="font-semibold text-warning">Plan too small</p>
                  )}
                  <p className="mt-0.5 text-sm text-text-muted">
                    {rec.reason ?? rec.warning ?? "Your plan meets the requirements."}
                  </p>
                </div>
              </div>
              {rec.recommendedPlanId && !rec.ok && (
                <div className="mt-3 pt-3 border-t border-border/50">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
                    Recommended plan
                  </p>
                  <p className="mt-1 text-sm text-text-muted">
                    Switch to a plan with at least {app.recommendedRam / 1024} GB RAM.
                  </p>
                </div>
              )}
              {rec.expected && (
                <div className="mt-4 pt-4 border-t border-border/50">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
                    Expected Performance
                  </p>
                  <div className="mt-2 space-y-1 text-sm font-mono text-text-muted">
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
            onClick={deployCluster}
            disabled={deploying || !canDeploy || !plan}
            className={`press w-full rounded-xl px-4 py-3 font-bold text-sm uppercase tracking-wider transition-colors ${
              canDeploy && plan
                ? "bg-accent font-bold text-accent-fg hover:bg-accent-hover shadow-[0_0_15px_rgba(0,217,160,0.25)] active:scale-[0.98]"
                : "border border-border/70 bg-surface/40 text-text-muted disabled:opacity-50 disabled:cursor-not-allowed"
            }`}
          >
            {deploying ? "Provisioning…" : canDeploy ? `Deploy ${app.name}` : "Select a larger plan to deploy"}
          </button>
          {!canDeploy && plan && (
            <p className="text-[11px] text-text-muted text-center">
              Your selected plan ({ramGb} GB RAM) is below {app.name} minimum ({app.minRam / 1024} GB).
              Choose a larger plan to proceed.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function categoryIcon(cat: string) {
  switch (cat) {
    case "support": return <Package size={20} weight="bold" />;
    case "dev-tool": return <Terminal size={20} weight="bold" />;
    case "ai": return <Package size={20} weight="bold" />;
    case "website": return <HardDrives size={20} weight="bold" />;
    default: return <Package size={20} weight="bold" />;
  }
}
