"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { StatusDot, EmptyState, TableSkeleton, Skeleton, GridSkeleton } from "@nairacloud/ui";
import { Plus, MagnifyingGlass, HardDrives, ArrowDown } from "@phosphor-icons/react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import {
  resolveInstanceSshHost,
  resolveInstanceSshPort,
  type InstanceSshSource,
} from "@/lib/instance-ssh";
import { InstanceMenu } from "@/components/instance-menu";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PageHeader, LinkButton, SecondaryButton, DashCard, PrimaryButton } from "@/components/dashboard";
import { useInstanceRealtime } from "@/hooks/use-instance-realtime";
import { useRefreshOnFocus } from "@/hooks/use-refresh-on-focus";

type Instance = {
  id: string;
  hostname: string;
  status: string;
  plan: string;
  ip: string;
  sshHost: string;
  sshPort: number;
  os: string;
  createdAt: string;
  expiresAt: string;
  usage: { cpu: number; ram: number; disk: number };
  quarantine?: { active?: boolean; reason?: string } | null;
};
type Plan = { id: string; slug: string; name: string; description: string; cpu: number; ramMb: number; storageGb: number; priceNgn: number; status: string };

const STATUS_FILTERS = ["All", "Running", "Creating", "Degraded", "Stopped", "Error", "Suspended"] as const;

function statusBucket(status: string): (typeof STATUS_FILTERS)[number] | "Other" {
  const key = status.trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (key === "RUNNING" || key === "ACTIVE") return "Running";
  if (["CREATING", "BOOTING", "REBUILDING", "RESTARTING", "WAITLISTED", "PROVISIONING", "DELETING", "PENDING"].includes(key)) {
    return "Creating";
  }
  if (key === "DEGRADED" || key === "MAINTENANCE") return "Degraded";
  if (key === "STOPPED" || key === "STOPPING") return "Stopped";
  if (["ERROR", "FAILED", "OFFLINE", "DOWN"].includes(key)) return "Error";
  if (key === "SUSPENDED" || key === "PAUSED") return "Suspended";
  return "Other";
}

type ApiInstance = {
  id?: string;
  hostname?: string;
  status?: string;
  plan?: string | { name?: string } | null;
  ip?: string;
  sshPort?: number;
  os?: string;
  image?: string;
  createdAt?: string;
  expiresAt?: string;
  usage?: { cpu: number; ram: number; disk: number };
  portMappings?: Array<{ hostPort?: number }> | null;
  quarantine?: { active?: boolean; reason?: string } | null;
};

function normalizeInstance(i: ApiInstance): Instance {
  const src: InstanceSshSource = {
    ip: i.ip,
    sshPort: i.sshPort,
    actualSshPort: (i as { actualSshPort?: number }).actualSshPort,
    portMappings: i.portMappings,
  };
  return {
    id: String(i.id ?? ""),
    hostname: String(i.hostname ?? ""),
    status: String((i as { containerStatus?: string }).containerStatus ?? i.status ?? ""),
    plan: typeof i.plan === "string" ? i.plan : String(i.plan?.name ?? ""),
    ip: String(i.ip ?? ""),
    sshHost: resolveInstanceSshHost(src),
    sshPort: resolveInstanceSshPort(src),
    os: String((i as { actualImage?: string }).actualImage ?? i.os ?? i.image ?? "").replace(/^nairacloud\/bootstrap:/, ""),
    createdAt: String(i.createdAt ?? ""),
    expiresAt: String(i.expiresAt ?? ""),
    usage: i.usage ?? { cpu: 0, ram: 0, disk: 0 },
    quarantine: i.quarantine ?? null,
  };
}

export default function InstancesPage() {
  const router = useRouter();
  const [instances, setInstances] = useState<Instance[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshInstances = useCallback(async (quiet = false) => {
    try {
      const [insts, pl] = await Promise.all([
        api().get("/v1/instances") as Promise<{
          items: ApiInstance[];
          meta: { page: number; limit: number; total: number };
        }>,
        api().get("/v1/plans") as Promise<Plan[]>,
      ]);
      setInstances((insts.items ?? []).map(normalizeInstance));
      setPlans(pl ?? []);
    } catch (err) {
      console.error("Failed to load instances", err);
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshInstances(false);
  }, [refreshInstances]);

  const onStatus = useCallback((instanceId: string, status: string) => {
    setInstances((prev) =>
      prev.map((i) => (i.id === instanceId ? { ...i, status } : i)),
    );
  }, []);
  const onProgress = useCallback(() => {
    void refreshInstances(true);
  }, [refreshInstances]);
  const realtimeConnected = useInstanceRealtime(onStatus, onProgress);

  useEffect(() => {
    const ms = realtimeConnected ? 15_000 : 5_000;
    const timer = window.setInterval(() => void refreshInstances(true), ms);
    return () => window.clearInterval(timer);
  }, [realtimeConnected, refreshInstances]);

  // Auto-refresh when the user returns to the tab so the list never looks stale.
  useRefreshOnFocus(() => void refreshInstances(true), realtimeConnected === "disconnected");

  const planById = (slug: string) => plans.find((p) => p.slug === slug.toLowerCase() || p.name.toLowerCase() === slug.toLowerCase());

  const [status, setStatus] = useState<(typeof STATUS_FILTERS)[number]>("All");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"created" | "name">("created");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState<"restart" | "delete" | null>(null);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return instances
      .filter((i) => (status === "All" ? true : statusBucket(i.status) === status))
      .filter((i) => !needle || i.hostname.toLowerCase().includes(needle) || i.ip.includes(needle))
      .sort((a, b) => (sort === "name" ? a.hostname.localeCompare(b.hostname) : new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
  }, [instances, status, q, sort]);

  const allSelected = filtered.length > 0 && filtered.every((i) => selected.has(i.id));
  const toggleAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation();
    setSelected(allSelected ? new Set() : new Set(filtered.map((i) => i.id)));
  };
  const toggle = (e: React.ChangeEvent<HTMLInputElement>, id: string) => {
    e.stopPropagation();
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };

  const someSelected = selected.size > 0 && !allSelected;
  const selectAllRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = someSelected;
  }, [someSelected]);

  // Never keep a hidden instance selected: bulk restart/delete acts on every selected id,
  // including ones the current search/status filter has filtered out of view.
  useEffect(() => {
    setSelected((prev) => {
      const visible = new Set(filtered.map((i) => i.id));
      const next = new Set([...prev].filter((id) => visible.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [filtered]);

  const runBulk = async () => {
    const targets = instances.filter((i) => selected.has(i.id));
    try {
      for (const i of targets) {
        // Optimistic: mark each instance updating in-place; roll back on failure.
        setInstances((prev) =>
          prev.map((ii) => (ii.id === i.id ? { ...ii, status: bulk === "restart" ? "PROVISIONING" : "DELETING" } : ii)),
        );
        if (bulk === "restart") await api().post(`/v1/instances/${i.id}/action`, { action: "REBOOT" });
        if (bulk === "delete") await api().del(`/v1/instances/${i.id}`);
      }
      toast.success(bulk === "delete" ? `Deleted ${targets.length} instance${targets.length === 1 ? "" : "s"}` : `Restarted ${targets.length} instance${targets.length === 1 ? "" : "s"}`);
      const updated = await api().get("/v1/instances") as { items: ApiInstance[]; meta: { page: number; limit: number; total: number } };
      setInstances((updated.items ?? []).map(normalizeInstance));
    } catch (err) {
      toast.error("Bulk action failed");
      // Roll back all optimistic status updates
      setInstances((prev) =>
        prev.map((ii) => {
          if (selected.has(ii.id)) {
            return bulk === "restart" ? { ...ii, status: "Running" } : { ...ii, status: "Active" };
          }
          return ii;
        }),
      );
    }
    setSelected(new Set());
    setBulk(null);
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Compute"
        title={loading ? "" : "Instances"}
        description={loading ? "" : "Clusters and marketplace apps. Main site is hostname.nairacloud.xyz; each app gets a short id URL."}
        actions={
          <PrimaryButton onClick={() => router.push("/dashboard/instances/new")} disabled={loading}>
            <Plus size={14} weight="bold" aria-hidden /> Deploy
          </PrimaryButton>
        }
      />

      {loading ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-9 w-48" />
            <Skeleton className="h-9 w-32" />
            <Skeleton className="h-9 w-32" />
          </div>
          <GridSkeleton items={8} cols={{ base: 1, sm: 2, lg: 3 }} />
        </div>
      ) : (
        <>
          <div className="flex flex-col sm:flex-row flex-wrap items-center gap-2 sm:items-center">
            <label className="flex h-9 w-full shrink-0 cursor-pointer items-center gap-2 rounded-sm border border-border-secondary bg-control px-3 sm:w-auto">
              <input
                ref={selectAllRef}
                type="checkbox"
                aria-label="Select all instances"
                checked={allSelected}
                disabled={filtered.length === 0}
                onChange={toggleAll}
                className="h-4 w-4 cursor-pointer accent-accent disabled:cursor-not-allowed disabled:opacity-50"
              />
              <span className="text-sm text-text-muted">Select all</span>
            </label>

            <div className="flex min-w-0 flex-1 items-center gap-2 rounded-sm border border-border-secondary bg-control px-3 h-9 w-full sm:max-w-xs focus-within:border-border-hover">
              <MagnifyingGlass size={14} aria-hidden className="shrink-0 text-text-muted" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search hostname or IP"
                className="w-full bg-transparent text-sm text-text placeholder-text-muted focus:outline-none"
              />
            </div>

            <div className="flex h-9 items-center rounded-sm border border-border-secondary bg-control px-3 w-full sm:w-auto">
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as (typeof STATUS_FILTERS)[number])}
                className="appearance-none bg-transparent pr-4 text-sm text-text focus:outline-none cursor-pointer w-full"
              >
                {STATUS_FILTERS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            <div className="flex h-9 items-center rounded-sm border border-border-secondary bg-control px-3 w-full sm:w-auto">
              <ArrowDown size={14} aria-hidden className="shrink-0 text-text-muted mr-2" />
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as "created" | "name")}
                className="appearance-none bg-transparent pr-4 text-sm text-text focus:outline-none cursor-pointer w-full"
              >
                <option value="created">Newest first</option>
                <option value="name">Name A–Z</option>
              </select>
            </div>

            {selected.size > 0 && (
              <div className="flex items-center gap-2 w-full sm:w-auto sm:ml-auto">
                <SecondaryButton onClick={() => setBulk("restart")} className="w-full sm:w-auto">
                  Restart ({selected.size})
                </SecondaryButton>
                <button
                  type="button"
                  onClick={() => setBulk("delete")}
                  className="press inline-flex h-9 items-center justify-center rounded-sm border border-danger/40 bg-danger/5 px-3.5 text-sm font-medium text-danger transition-colors hover:bg-danger/10 w-full sm:w-auto"
                >
                  Delete ({selected.size})
                </button>
              </div>
            )}
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              title={instances.length === 0 ? "No instances deployed" : "No results found"}
              body={instances.length === 0 ? "Get your first cloud server online in minutes." : "Try adjusting your search or status filter."}
              icon={<HardDrives size={32} />}
              action={
                instances.length === 0 ? (
                  <LinkButton href="/dashboard/instances/new">Deploy instance</LinkButton>
                ) : undefined
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((i) => {
                const plan = planById(`pl_${i.plan.toLowerCase()}`);
                const isSelected = selected.has(i.id);
                return (
                  <div key={i.id} className="relative">
                    <input
                      type="checkbox"
                      aria-label={`Select ${i.hostname}`}
                      checked={isSelected}
                      onChange={(e) => toggle(e, i.id)}
                      className="absolute left-3 top-[26px] z-10 h-4 w-4 cursor-pointer accent-accent"
                    />
                    <Link
                      href={`/dashboard/instances/${i.id}`}
                      className="elev-1 block h-full cursor-pointer rounded-md transition-colors hover:border-border"
                    >
                      <DashCard className={`flex h-full flex-col py-4 pl-11 pr-4${isSelected ? " ring-1 ring-accent/40" : ""}`}>
                        <div className="flex min-w-0 items-start gap-3 pr-12">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border-subtle bg-surface">
                            <StatusDot status={i.status} label={false} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-mono text-sm font-medium text-white" title={i.hostname}>{i.hostname}</p>
                            <div className="mt-0.5 flex min-w-0 items-center gap-2">
                              {i.quarantine?.active ? (
                                <span className="shrink-0 rounded-sm border border-danger/40 bg-danger/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-danger">
                                  Quarantined
                                </span>
                              ) : (
                                <StatusDot status={i.status} className="min-w-0" />
                              )}
                              <span className="min-w-0 truncate text-xs text-text-muted" title={i.os}>{i.os}</span>
                            </div>
                          </div>
                        </div>
                        <div className="mt-3 min-w-0 space-y-1.5 border-t border-border-faint pt-3 text-sm text-text-muted">
                          <p className="truncate font-mono text-text-secondary" title={i.plan}>{i.plan}</p>
                          <p className="flex min-w-0 items-center gap-1">
                            <span className="min-w-0 truncate font-mono" title={i.sshHost || i.ip}>{i.sshHost || i.ip}</span>
                          </p>
                          <p className="truncate font-mono">
                            {plan ? `${plan.cpu}c / ${plan.ramMb / 1024}GB / ${plan.storageGb}GB` : "—"}
                          </p>
                          <p>{new Date(i.createdAt).toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" })}</p>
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
        </>
      )}

      <ConfirmDialog
        open={bulk !== null}
        title={bulk === "delete" ? `Delete ${selected.size} instance${selected.size === 1 ? "" : "s"}?` : `Restart ${selected.size} instance${selected.size === 1 ? "" : "s"}?`}
        body={bulk === "delete" ? "All data on the selected instances is erased immediately and cannot be recovered. This action is irreversible." : "Running instances will restart; stopped ones will be brought back up."}
        confirmLabel={bulk === "delete" ? "Delete" : "Restart"}
        onClose={() => setBulk(null)}
        onConfirm={runBulk}
      />
    </div>
  );
}
