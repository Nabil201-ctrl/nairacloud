"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { StatusDot, EmptyState } from "@nairacloud/ui";
import { Plus, MagnifyingGlass, HardDrives } from "@phosphor-icons/react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { InstanceMenu } from "@/components/instance-menu";
import { ConfirmDialog } from "@/components/confirm-dialog";

type Instance = { id: string; hostname: string; status: string; plan: string; ip: string; sshHost: string; sshPort: number; node: string; region: string; os: string; createdAt: string; expiresAt: string; usage: { cpu: number; ram: number; disk: number } };
type Plan = { id: string; slug: string; name: string; description: string; cpu: number; ramMb: number; storageGb: number; priceNgn: number; status: string };

const STATUS_FILTERS = ["All", "Running", "Stopped", "Error", "Suspended"] as const;

type ApiInstance = Instance & { node?: { ip?: string } | null; plan?: string | { name?: string } | null };

function normalizeInstance(i: ApiInstance): Instance {
  return {
    ...i,
    plan: typeof i.plan === "string" ? i.plan : String((i.plan as { name?: string } | null | undefined)?.name ?? ""),
    sshHost: i.node?.ip || i.ip,
    sshPort: Number(i.sshPort ?? 22) || 22,
  };
}

export default function InstancesPage() {
  const router = useRouter();
  const [instances, setInstances] = useState<Instance[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        const [insts, pl] = await Promise.all([
          api().get("/v1/instances") as Promise<{ items: ApiInstance[];
            meta: { page: number; limit: number; total: number };
          }>,
          api().get("/v1/plans") as Promise<Plan[]>,
        ]);
        setInstances((insts.items ?? []).map(normalizeInstance));
        setPlans(pl ?? []);
      } catch (err) {
        console.error("Failed to load instances", err);
      }
    };
    void load();
  }, []);

  const planById = (slug: string) => plans.find((p) => p.slug === slug.toLowerCase() || p.name.toLowerCase() === slug.toLowerCase());

  const [status, setStatus] = useState<(typeof STATUS_FILTERS)[number]>("All");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"created" | "name">("created");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState<"restart" | "delete" | null>(null);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return instances
      .filter((i) => (status === "All" ? true : i.status === status))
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

  const runBulk = async () => {
    const targets = instances.filter((i) => selected.has(i.id));
    try {
      for (const i of targets) {
        if (bulk === "restart") await api().post(`/v1/instances/${i.id}/action`, { action: "REBOOT" });
        if (bulk === "delete") await api().del(`/v1/instances/${i.id}`);
      }
      toast.success(bulk === "delete" ? `Deleted ${targets.length} instance${targets.length === 1 ? "" : "s"}` : `Restarted ${targets.length} instance${targets.length === 1 ? "" : "s"}`);
      const updated = await api().get("/v1/instances") as { items: ApiInstance[]; meta: { page: number; limit: number; total: number } };
      setInstances((updated.items ?? []).map(normalizeInstance));
    } catch (err) {
      toast.error("Bulk action failed");
    }
    setSelected(new Set());
    setBulk(null);
  };

  return (
    <div className="max-w-6xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-medium tracking-tight text-text">Instances</h1>
          <p className="mt-1 text-sm text-text-muted">Manage your compute infrastructure.</p>
        </div>
        <a href="/dashboard/instances/new" className="press flex items-center gap-2 rounded-md bg-accent px-5 py-2 text-sm font-bold text-accent-fg hover:bg-accent-hover transition-colors">
          <Plus size={16} weight="bold" aria-hidden /> Deploy Instance
        </a>
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-md border border-border bg-surface-hover/30 px-3 py-2 sm:max-w-xs focus-within:border-border-hover focus-within:bg-surface-hover/50 transition-colors">
          <MagnifyingGlass size={16} aria-hidden className="shrink-0 text-text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search hostname or IP" className="w-full bg-transparent text-sm text-text placeholder-text-muted/60 focus:outline-none" />
        </div>
        
        <div className="flex items-center gap-2 rounded-md border border-border bg-surface-hover/30 px-3 py-2 focus-within:border-border-hover transition-colors">
          <select value={status} onChange={(e) => setStatus(e.target.value as (typeof STATUS_FILTERS)[number])} className="bg-transparent text-sm text-text focus:outline-none w-full appearance-none pr-4 cursor-pointer">
            {STATUS_FILTERS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>

        {selected.size > 0 && (
          <div className="ml-auto flex items-center gap-2">
            <button type="button" onClick={() => setBulk("restart")} className="press rounded-md border border-border bg-surface-hover/30 px-4 py-2 text-sm font-medium hover:border-border-hover hover:bg-surface-hover transition-colors">Restart ({selected.size})</button>
            <button type="button" onClick={() => setBulk("delete")} className="press rounded-md border border-danger/40 bg-danger/5 px-4 py-2 text-sm font-medium text-danger hover:border-danger hover:bg-danger/10 transition-colors">Delete ({selected.size})</button>
          </div>
        )}
      </div>

      <div className="mt-4 overflow-x-auto rounded-md border border-border bg-surface/30">
        {filtered.length === 0 ? (
          <EmptyState 
            title={instances.length === 0 ? "No instances deployed" : "No results found"} 
            body={instances.length === 0 ? "Get your first cloud server online in minutes." : "Try adjusting your search or status filter."} 
            icon={<HardDrives size={32} />}
            action={instances.length === 0 ? <a href="/dashboard/instances/new" className="press inline-flex items-center justify-center rounded-md bg-accent px-4 py-2 text-sm font-bold text-accent-fg hover:bg-accent-hover transition-colors">Deploy instance</a> : undefined} 
          />
        ) : (
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-hover/20 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                <th className="w-12 px-4 py-3 text-center">
                  <input type="checkbox" aria-label="Select all" checked={allSelected} onChange={toggleAll} className="h-3.5 w-3.5 cursor-pointer accent-accent" />
                </th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Hostname</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">IP Address</th>
                <th className="px-4 py-3">Region</th>
                <th className="px-4 py-3">Resources</th>
                <th className="px-4 py-3">Created</th>
                <th className="w-12 px-4 py-3 text-right"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {filtered.map((i) => {
                const plan = planById(`pl_${i.plan.toLowerCase()}`);
                return (
                  <tr 
                    key={i.id} 
                    className="group cursor-pointer transition-colors hover:bg-surface-hover/50"
                    onClick={() => router.push(`/dashboard/instances/${i.id}`)}
                  >
                    <td className="px-4 py-4 text-center" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" aria-label={`Select ${i.hostname}`} checked={selected.has(i.id)} onChange={(e) => toggle(e, i.id)} className="h-3.5 w-3.5 cursor-pointer accent-accent" />
                    </td>
                    <td className="px-4 py-4">
                      <StatusDot status={i.status} />
                    </td>
                    <td className="px-4 py-4">
                      <p className="font-mono text-sm font-medium text-text group-hover:text-accent transition-colors">{i.hostname}</p>
                      <p className="mt-0.5 font-mono text-[10px] text-text-muted">{i.os}</p>
                    </td>
                    <td className="px-4 py-4 font-mono text-xs">{i.plan}</td>
                    <td className="px-4 py-4 font-mono text-xs text-text-muted/80">{i.sshHost || i.ip}</td>
                    <td className="px-4 py-4 text-xs text-text-muted">{i.region}</td>
                    <td className="px-4 py-4 font-mono text-[11px] text-text-muted/80">
                      {plan ? `${plan.cpu}c / ${plan.ramMb / 1024}g / ${plan.storageGb}g` : "-"}
                    </td>
                    <td className="px-4 py-4 text-xs text-text-muted">{new Date(i.createdAt).toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" })}</td>
                    <td className="px-4 py-4 text-right" onClick={(e) => e.stopPropagation()}>
                      <InstanceMenu instance={i} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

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