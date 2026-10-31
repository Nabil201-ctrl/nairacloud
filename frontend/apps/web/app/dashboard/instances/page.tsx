"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { StatusDot, EmptyState, TableSkeleton } from "@nairacloud/ui";
import { ArrowDown, HardDrives, MagnifyingGlass, Plus, WarningCircle } from "@phosphor-icons/react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import {
  resolveInstanceSshHost,
  resolveInstanceSshPort,
  type InstanceSshSource,
} from "@/lib/instance-ssh";
import { InstanceMenu } from "@/components/instance-menu";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PageHeader, LinkButton, SecondaryButton } from "@/components/dashboard";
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

function formatDate(iso: string): string {
  const value = new Date(iso);
  if (Number.isNaN(value.getTime())) return "—";
  return value.toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" });
}

export default function InstancesPage() {
  const [instances, setInstances] = useState<Instance[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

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
      setLoadError(null);
    } catch (err) {
      console.error("Failed to load instances", err);
      if (!quiet) setLoadError("We couldn't load your instances. Check your connection and try again.");
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshInstances(false);
  }, [refreshInstances]);

  const onStatus = useCallback((instanceId: string, status: string) => {
    setInstances((prev) => prev.map((i) => (i.id === instanceId ? { ...i, status } : i)));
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

  useRefreshOnFocus(() => void refreshInstances(true), realtimeConnected === "disconnected");

  const planFor = (name: string) =>
    plans.find((p) => p.slug === name.toLowerCase() || p.name.toLowerCase() === name.toLowerCase());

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
        setInstances((prev) =>
          prev.map((ii) => (ii.id === i.id ? { ...ii, status: bulk === "restart" ? "PROVISIONING" : "DELETING" } : ii)),
        );
        if (bulk === "restart") await api().post(`/v1/instances/${i.id}/action`, { action: "REBOOT" });
        if (bulk === "delete") await api().del(`/v1/instances/${i.id}`);
      }
      toast.success(bulk === "delete" ? `Deleted ${targets.length} instance${targets.length === 1 ? "" : "s"}` : `Restarted ${targets.length} instance${targets.length === 1 ? "" : "s"}`);
      const updated = await api().get("/v1/instances") as { items: ApiInstance[]; meta: { page: number; limit: number; total: number } };
      setInstances((updated.items ?? []).map(normalizeInstance));
    } catch {
      toast.error("Bulk action failed");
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

  const empty = instances.length === 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Instances"
        description="Every server in your workspace. Open one to connect, inspect usage, or change its configuration."
        actions={
          <LinkButton href="/dashboard/instances/new">
            <Plus size={14} weight="bold" aria-hidden /> Create instance
          </LinkButton>
        }
      />

      {loading ? (
        <TableSkeleton rows={6} columns={5} />
      ) : loadError ? (
        <div className="rounded-lg border border-danger/30 bg-danger/5 p-5">
          <div className="flex items-start gap-3">
            <WarningCircle size={18} weight="fill" className="mt-0.5 shrink-0 text-danger" />
            <div className="min-w-0 flex-1">
              <p className="text-sm text-text">{loadError}</p>
              <SecondaryButton
                className="mt-4 h-9"
                onClick={() => {
                  setLoading(true);
                  void refreshInstances(false);
                }}
              >
                Try again
              </SecondaryButton>
            </div>
          </div>
        </div>
      ) : empty ? (
        <EmptyState
          title="No instances deployed"
          body="Create a server and it will appear here with its address, status, and plan."
          icon={<HardDrives size={30} />}
          action={<LinkButton href="/dashboard/instances/new">Create instance</LinkButton>}
        />
      ) : (
        <>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md border border-border-secondary bg-control px-3 focus-within:border-border-hover sm:max-w-sm">
              <MagnifyingGlass size={14} aria-hidden className="shrink-0 text-text-muted" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search hostname or IP"
                aria-label="Search instances"
                className="w-full bg-transparent text-sm text-text placeholder:text-text-muted focus:outline-none"
              />
            </div>

            <label className="flex h-9 items-center gap-2 rounded-md border border-border-secondary bg-control px-3">
              <span className="text-xs text-text-muted">Status</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as (typeof STATUS_FILTERS)[number])}
                aria-label="Filter by status"
                className="appearance-none bg-transparent pr-4 text-sm text-text focus:outline-none"
              >
                {STATUS_FILTERS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>

            <label className="flex h-9 items-center gap-2 rounded-md border border-border-secondary bg-control px-3">
              <ArrowDown size={14} aria-hidden className="shrink-0 text-text-muted" />
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as "created" | "name")}
                aria-label="Sort instances"
                className="appearance-none bg-transparent pr-4 text-sm text-text focus:outline-none"
              >
                <option value="created">Newest first</option>
                <option value="name">Name A-Z</option>
              </select>
            </label>

            {selected.size > 0 ? (
              <div className="flex items-center gap-2 sm:ml-auto">
                <span className="text-xs text-text-muted">{selected.size} selected</span>
                <SecondaryButton onClick={() => setBulk("restart")} className="h-9">
                  Restart
                </SecondaryButton>
                <button
                  type="button"
                  onClick={() => setBulk("delete")}
                  className="press inline-flex h-9 items-center justify-center rounded-md border border-danger/40 px-3 text-xs font-medium text-danger transition-colors hover:bg-danger/10"
                >
                  Delete
                </button>
              </div>
            ) : null}
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              title="No matching instances"
              body="Try a different search term or status filter."
              icon={<HardDrives size={30} />}
            />
          ) : (
            <div className="overflow-hidden rounded-lg border border-border-subtle">
              <table className="w-full table-fixed border-collapse text-left">
                <caption className="sr-only">All instances in your workspace</caption>
                <thead className="bg-surface/50">
                  <tr className="border-b border-border-subtle text-xs text-text-muted">
                    <th scope="col" className="w-10 px-3 py-2.5">
                      <input
                        ref={selectAllRef}
                        type="checkbox"
                        aria-label="Select all instances"
                        checked={allSelected}
                        disabled={filtered.length === 0}
                        onChange={toggleAll}
                        className="h-4 w-4 cursor-pointer accent-accent disabled:cursor-not-allowed disabled:opacity-50"
                      />
                    </th>
                    <th scope="col" className="w-[32%] px-3 py-2.5 font-medium">Instance</th>
                    <th scope="col" className="w-[18%] px-3 py-2.5 font-medium">Status</th>
                    <th scope="col" className="hidden w-[18%] px-3 py-2.5 font-medium md:table-cell">Plan</th>
                    <th scope="col" className="hidden w-[20%] px-3 py-2.5 font-medium lg:table-cell">Address</th>
                    <th scope="col" className="hidden w-[12%] px-3 py-2.5 font-medium xl:table-cell">Created</th>
                    <th scope="col" className="w-12 px-2 py-2.5"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-faint">
                  {filtered.map((i) => {
                    const plan = planFor(i.plan);
                    const isSelected = selected.has(i.id);
                    return (
                      <tr key={i.id} className={isSelected ? "bg-nav-active/60" : "transition-colors hover:bg-surface/40"}>
                        <td className="px-3 py-3">
                          <input
                            type="checkbox"
                            aria-label={`Select ${i.hostname}`}
                            checked={isSelected}
                            onChange={(e) => toggle(e, i.id)}
                            className="h-4 w-4 cursor-pointer accent-accent"
                          />
                        </td>
                        <td className="min-w-0 px-3 py-3">
                          <Link href={`/dashboard/instances/${i.id}`} className="block min-w-0">
                            <span className="block truncate font-mono text-[13px] font-medium text-text hover:text-accent">{i.hostname}</span>
                            <span className="mt-0.5 block truncate text-[11px] text-text-muted">
                              {i.quarantine?.active ? "Quarantined" : i.os || "Instance"}
                            </span>
                          </Link>
                        </td>
                        <td className="px-3 py-3">
                          <StatusDot status={i.status} />
                        </td>
                        <td className="hidden px-3 py-3 md:table-cell">
                          <span className="block truncate text-xs text-text-secondary">{i.plan || "—"}</span>
                          <span className="mt-0.5 block truncate text-[11px] text-text-muted">
                            {plan ? `${plan.cpu} vCPU / ${plan.ramMb >= 1024 ? `${plan.ramMb / 1024} GB` : `${plan.ramMb} MB`}` : "Plan unavailable"}
                          </span>
                        </td>
                        <td className="hidden px-3 py-3 lg:table-cell">
                          <span className="block truncate font-mono text-xs text-text-secondary" title={i.sshHost || i.ip}>{i.sshHost || i.ip || "—"}</span>
                          <span className="mt-0.5 block text-[11px] text-text-muted">Port {i.sshPort}</span>
                        </td>
                        <td className="hidden px-3 py-3 text-xs text-text-muted xl:table-cell">{formatDate(i.createdAt)}</td>
                        <td className="px-2 py-3 text-right">
                          <InstanceMenu instance={i} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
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
