"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { StatusDot, PriceTag, EmptyState, GridSkeleton, StatGridSkeleton, EmptyStateSkeleton } from "@nairacloud/ui";
import { InstanceMenu } from "@/components/instance-menu";
import { ArrowRight, Plus, TerminalWindow, ComputerTower, Wallet, TrendUp, HardDrive } from "@phosphor-icons/react";
import { api } from "@/lib/api";
import { DashCard, PageHeader, PrimaryButton, SegmentedControl } from "@/components/dashboard";
import { useInstanceRealtime } from "@/hooks/use-instance-realtime";

const STAT_ICON =
  "flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-border-subtle bg-surface text-text-secondary";

/**
 * Every Overview stat tile renders through this one component so the four cards
 * keep identical padding, typography and footer alignment (a hand-written tile
 * with an extra inline link used to stretch the others and leave dead space).
 */
function StatTile({
  label,
  value,
  icon,
  href,
  cta,
}: {
  label: string;
  value: ReactNode;
  icon: ReactNode;
  href: string;
  cta: string;
}) {
  return (
    <DashCard className="elev-1 flex flex-col">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-text-muted">{label}</p>
          <p className="mt-2 font-mono text-2xl font-medium tracking-tight text-white tabular-nums">{value}</p>
        </div>
        <div className={STAT_ICON} aria-hidden>{icon}</div>
      </div>
      <Link
        href={href}
        className="mt-auto inline-flex items-center gap-1 pt-3 text-sm text-text-secondary transition-colors hover:text-white"
      >
        {cta} <ArrowRight size={12} weight="bold" />
      </Link>
    </DashCard>
  );
}

type Instance = {
  id: string;
  hostname: string;
  status: string;
  plan: string;
  ip: string;
  os: string;
  createdAt: string;
  expiresAt: string;
  usage: { cpu: number; ram: number; disk: number };
};
type Plan = {
  id: string;
  slug: string;
  name: string;
  description: string;
  cpu: number;
  ramMb: number;
  storageGb: number;
  priceNgn: number;
  status: string;
};

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function planNameOf(plan: unknown): string {
  if (typeof plan === "string") return plan;
  if (plan && typeof plan === "object" && "name" in plan && typeof (plan as { name: unknown }).name === "string") {
    return (plan as { name: string }).name;
  }
  return "";
}

function normalizeInstance(raw: Record<string, unknown>): Instance {
  const usage = raw.usage as Instance["usage"] | undefined;
  return {
    id: String(raw.id ?? ""),
    hostname: String(raw.hostname ?? ""),
    status: String(raw.containerStatus ?? raw.status ?? ""),
    plan: planNameOf(raw.plan),
    ip: String(raw.ip ?? ""),
    os: String(raw.os ?? raw.image ?? "").replace(/^nairacloud\/bootstrap:/, ""),
    createdAt: String(raw.createdAt ?? ""),
    expiresAt: String(raw.expiresAt ?? ""),
    usage: usage ?? { cpu: 0, ram: 0, disk: 0 },
  };
}

function isActiveStatus(status: string): boolean {
  const key = status.trim().toUpperCase();
  return ["RUNNING", "CREATING", "BOOTING", "RESTARTING", "REBUILDING", "WAITLISTED"].includes(key);
}

export default function OverviewPage() {
  const router = useRouter();
  const [instances, setInstances] = useState<Instance[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [balance, setBalance] = useState(0);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [usageView, setUsageView] = useState<"cluster" | "instance">("cluster");

  const refresh = useCallback(async (quiet = false) => {
    try {
      const [insts, wallet, pl, me] = await Promise.all([
        api().get("/v1/instances") as Promise<{
          items: Record<string, unknown>[];
          meta: { page: number; limit: number; total: number };
        }>,
        api().get("/v1/billing/wallet") as Promise<{ balance: number; transactions: unknown[] }>,
        api().get("/v1/plans") as Promise<Plan[]>,
        api().get("/v1/auth/me") as Promise<{ name: string | null; email: string }>,
      ]);
      setInstances((insts.items ?? []).map(normalizeInstance));
      setPlans(pl ?? []);
      setBalance(wallet?.balance ?? 0);
      const name = me?.name?.trim() || me?.email?.split("@")[0] || null;
      setDisplayName(name);
    } catch (err) {
      console.error("Failed to load dashboard", err);
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh(false);
  }, [refresh]);

  const onStatus = useCallback((instanceId: string, status: string) => {
    setInstances((prev) =>
      prev.map((i) => (i.id === instanceId ? { ...i, status } : i)),
    );
  }, []);
  const onProgress = useCallback(() => {
    void refresh(true);
  }, [refresh]);
  const realtimeConnected = useInstanceRealtime(onStatus, onProgress);

  useEffect(() => {
    const ms = realtimeConnected ? 15_000 : 5_000;
    const timer = window.setInterval(() => void refresh(true), ms);
    return () => window.clearInterval(timer);
  }, [realtimeConnected, refresh]);

  const matchPlan = (name: string) =>
    plans.find((p) => p.name === name || p.slug === name.toLowerCase() || p.name.toLowerCase() === name.toLowerCase());

  const running = instances.filter((i) => isActiveStatus(i.status));

  const monthlySpend = useMemo(
    () => running.reduce((sum, i) => sum + (matchPlan(i.plan)?.priceNgn ?? 0), 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [running, plans],
  );

  const totalStorage = useMemo(
    () => running.reduce((sum, i) => sum + (matchPlan(i.plan)?.storageGb ?? 0), 0),
    [running, plans],
  );

  const clusterCpu = useMemo(
    () => Math.round(running.reduce((sum, i) => sum + i.usage.cpu, 0) / Math.max(running.length, 1)),
    [running],
  );
  const clusterRam = useMemo(
    () => running.reduce((sum, i) => sum + i.usage.ram, 0),
    [running],
  );
  const clusterDisk = useMemo(
    () => running.reduce((sum, i) => sum + i.usage.disk, 0),
    [running],
  );

  const statSkeleton = <StatGridSkeleton items={4} />;

  const instanceSkeleton = <GridSkeleton items={6} cols={{ base: 1, sm: 2, lg: 3 }} />;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Overview"
        title={loading ? "" : `${greeting()}${displayName ? `, ${displayName}` : ""}`}
        description={loading ? "" : "Here is what is happening with your infrastructure today."}
        actions={
          <PrimaryButton onClick={() => router.push("/dashboard/instances/new")} disabled={loading}>
            <Plus size={14} weight="bold" /> Deploy Instance
          </PrimaryButton>
        }
      />

      {loading ? statSkeleton : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile
            label="Active instances"
            icon={<ComputerTower size={20} weight="bold" />}
            href="/dashboard/instances"
            cta="Manage instances"
            value={
              <>
                {running.length}
                <span className="ml-1 text-sm font-normal text-text-muted">/ {instances.length}</span>
              </>
            }
          />
          <StatTile
            label="Monthly run rate"
            icon={<TrendUp size={20} weight="bold" />}
            href="/dashboard/usage"
            cta="View usage"
            value={<PriceTag amount={monthlySpend} />}
          />
          <StatTile
            label="Wallet balance"
            icon={<Wallet size={20} weight="bold" />}
            href="/dashboard/billing/wallet"
            cta="Top up"
            value={<PriceTag amount={balance} />}
          />
          <StatTile
            label="Allocated storage"
            icon={<HardDrive size={20} weight="bold" />}
            href="/dashboard/usage"
            cta="View usage"
            value={`${totalStorage} GB`}
          />
        </div>
      )}

      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-medium text-white">Usage</h2>
          <SegmentedControl
            size="sm"
            value={usageView}
            onChange={setUsageView}
            options={[
              { value: "cluster", label: "Cluster" },
              { value: "instance", label: "Per instance" },
            ]}
          />
        </div>

        {usageView === "cluster" ? (
          <DashCard className="overflow-hidden">
            <dl className="divide-y divide-border-faint">
              <SpecRow
                k="Cluster CPU"
                v={`${clusterCpu}%`}
                subtitle={`${running.length} of ${instances.length} instances running`}
                mono
              />
              <SpecRow
                k="Cluster RAM"
                v={`${Math.round(clusterRam / 1024)} GB`}
                subtitle="Across running instances"
                mono
              />
              <SpecRow
                k="Cluster Disk"
                v={`${clusterDisk} GB`}
                subtitle="Allocated across running instances"
                mono
              />
              <SpecRow
                k="Monthly run rate"
                v={<PriceTag amount={monthlySpend} />}
                subtitle="Estimated monthly spend on active instances"
              />
            </dl>
          </DashCard>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {running.length === 0 ? (
              <EmptyState title="No running instances" body="Start an instance to see per-instance usage." />
            ) : (
              instances
                .filter((i) => isActiveStatus(i.status))
                .map((i) => {
                  const plan = matchPlan(i.plan);
                  return (
                    <DashCard key={i.id} className="elev-1 overflow-hidden">
                      <div className="px-4 py-3 border-b border-border-subtle">
                        <div className="flex items-center justify-between">
                          <p className="min-w-0 truncate font-mono text-sm font-medium text-white" title={i.hostname}>
                            {i.hostname}
                          </p>
                          <StatusDot
                            className="shrink-0"
                            status={i.status as "Running" | "Stopped" | "Error" | "Suspended" | "Creating" | "Paused" | "Degraded"}
                          />
                        </div>
                      </div>
                      <dl className="divide-y divide-border-faint px-4 py-3">
                        <SpecRow k="CPU" v={`${i.usage.cpu}%`} mono />
                        <SpecRow k="RAM" v={`${Math.round(i.usage.ram / 1024)} GB`} mono />
                        <SpecRow k="Disk" v={`${i.usage.disk} GB`} mono />
                        {plan ? (
                          <>
                            <SpecRow k="Plan" v={plan.name} />
                            <SpecRow k="Monthly" v={<PriceTag amount={plan.priceNgn} />} />
                          </>
                        ) : null}
                      </dl>
                    </DashCard>
                  );
                })
            )}
          </div>
        )}
      </div>

      <div className="space-y-4">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-white">Recent instances</h2>
            {!loading && instances.length > 0 ? (
              <Link href="/dashboard/instances" className="text-sm text-text-muted transition-colors hover:text-text-secondary">
                View all →
              </Link>
            ) : null}
          </div>

          {loading ? (
            instanceSkeleton
          ) : instances.length === 0 ? (
            <EmptyStateSkeleton />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {instances.slice(0, 6).map((i) => {
                const plan = matchPlan(i.plan);
                return (
                  <div key={i.id} className="relative">
                    <Link
                      href={`/dashboard/instances/${i.id}`}
                      className="elev-1 block h-full cursor-pointer rounded-md transition-colors hover:border-border"
                    >
                      <DashCard className="flex h-full flex-col p-4">
                        <div className="flex min-w-0 items-start gap-3 pr-12">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border-subtle bg-surface text-text-secondary">
                            <TerminalWindow size={16} weight="bold" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="mb-1 flex min-w-0 items-center gap-2">
                              <p className="min-w-0 flex-1 truncate font-mono text-sm font-medium text-white" title={i.hostname}>
                                {i.hostname}
                              </p>
                              <StatusDot
                                className="shrink-0"
                                status={i.status as "Running" | "Stopped" | "Error" | "Suspended" | "Creating" | "Paused" | "Degraded"}
                              />
                            </div>
                            <p className="truncate font-mono text-xs text-text-muted" title={[i.plan, i.os].filter(Boolean).join(" · ")}>
                              <span>{i.plan}</span>
                              <span aria-hidden> · </span>
                              <span>{i.os}</span>
                              {plan ? (
                                <>
                                  <span className="hidden sm:inline" aria-hidden> · </span>
                                  <span className="hidden sm:inline">{`${plan.cpu}vCPU`}</span>
                                  <span className="hidden sm:inline" aria-hidden> · </span>
                                  <span className="hidden sm:inline">
                                    {plan.ramMb >= 1024 ? `${plan.ramMb / 1024}GB` : `${plan.ramMb}MB`} RAM
                                  </span>
                                </>
                              ) : null}
                            </p>
                          </div>
                        </div>
                        <div className="mt-3 min-w-0 border-t border-border-faint pt-3 font-mono text-xs text-text-muted">
                          <span className="block truncate text-text-secondary" title={i.ip || undefined}>{i.ip || "—"}</span>
                        </div>
                      </DashCard>
                    </Link>
                    <div className="absolute right-2 top-2">
                      <InstanceMenu instance={i} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SpecRow({
  k,
  v,
  mono,
  subtitle,
}: {
  k: string;
  v: string | React.ReactNode;
  mono?: boolean;
  subtitle?: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1 px-4 py-3 transition-colors hover:bg-surface-hover/40 sm:flex-row sm:items-center sm:gap-4">
      <dt className="w-40 shrink-0 text-sm text-text-muted">{k}</dt>
      <dd className={`min-w-0 break-all text-sm text-white ${mono ? "font-mono text-xs" : ""}`}>{v}</dd>
      {subtitle && (
        <dd className="text-xs text-text-secondary">{subtitle}</dd>
      )}
    </div>
  );
}
