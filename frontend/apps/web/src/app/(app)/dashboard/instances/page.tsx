"use client";

import * as React from "react";
import { useMemo, useState } from "react";
import Link from "next/link";
import { StatusDot, EmptyState, TableSkeleton } from "@/components/ui";
import { Page, PageHeader } from "@/components/app-shell/page";
import { LinkButton, SecondaryButton } from "@/components/dashboard";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { ErrorState } from "@/components/error-state";
import { InstanceMenu } from "@/components/instance-menu";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  useInstances,
  useInstanceAction,
  useInstanceStart,
  useInstanceStop,
  useInstanceRestart,
  useDeleteInstance,
  type Instance,
} from "@/features/instances/instances";
import { errorMessage } from "@/lib/errors";
import { notifyError } from "@/lib/notify-error";
import { useDashboardAccess } from "@/features/settings/public-settings";
import { useProvisioningNotice } from "@/features/settings/public-settings";
import { AccessNotice } from "@/components/shared/access-notice";

const STATUS_FILTERS = [
  "All",
  "Running",
  "Creating",
  "Degraded",
  "Stopped",
  "Error",
  "Suspended",
] as const;

function statusBucket(
  status: string,
): (typeof STATUS_FILTERS)[number] | "Other" {
  const key = status
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
  if (key === "RUNNING" || key === "ACTIVE") return "Running";
  if (
    [
      "CREATING",
      "BOOTING",
      "REBUILDING",
      "RESTARTING",
      "WAITLISTED",
      "PROVISIONING",
      "DELETING",
      "PENDING",
    ].includes(key)
  ) {
    return "Creating";
  }
  if (key === "DEGRADED" || key === "MAINTENANCE") return "Degraded";
  if (key === "STOPPED" || key === "STOPPING") return "Stopped";
  if (["ERROR", "FAILED", "OFFLINE", "DOWN"].includes(key)) return "Error";
  if (key === "SUSPENDED" || key === "PAUSED") return "Suspended";
  return "Other";
}

function formatDate(iso: string): string {
  const value = new Date(iso);
  if (Number.isNaN(value.getTime())) return "—";
  return value.toLocaleDateString("en-NG", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function InstancesPage() {
  const access = useDashboardAccess();
  const { data, isPending, isError, error, refetch } = useInstances();
  const startInstance = useInstanceStart();
  const stopInstance = useInstanceStop();
  const restartInstance = useInstanceRestart();
  const actionInstance = useInstanceAction();
  const deleteInstance = useDeleteInstance();

  const instances: Instance[] = data?.items ?? [];
  const { paused } = useProvisioningNotice();
  const [status, setStatus] = useState<(typeof STATUS_FILTERS)[number]>("All");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"created" | "name">("created");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState<"restart" | "stop" | "delete" | null>(null);

  const runAction = async (id: string, action: "START" | "STOP" | "REBOOT") => {
    try {
      if (action === "START") await startInstance.mutateAsync(id);
      if (action === "STOP") await stopInstance.mutateAsync(id);
      if (action === "REBOOT")
        await actionInstance.mutateAsync({ id, action: { action: "REBOOT" } });
      toast.success(`Instance ${action.toLowerCase()} requested`);
      void refetch();
    } catch (err) {
      notifyError(err, `Failed to ${action.toLowerCase()} instance.`);
    }
  };

  const runBulk = async () => {
    const targets = instances.filter((i) => selected.has(i.id));
    try {
      for (const i of targets) {
        if (bulk === "restart")
          await actionInstance.mutateAsync({
            id: i.id,
            action: { action: "REBOOT" },
          });
        if (bulk === "stop") await stopInstance.mutateAsync(i.id);
        if (bulk === "delete") await deleteInstance.mutateAsync(i.id);
      }
      toast.success(
        bulk === "delete"
          ? `Deleted ${targets.length} instance${targets.length === 1 ? "" : "s"}`
          : `Action applied to ${targets.length} instance${targets.length === 1 ? "" : "s"}`,
      );
      void refetch();
    } catch (err) {
      notifyError(err, "That bulk action didn’t finish. Try again.");
    }
    setSelected(new Set());
    setBulk(null);
  };

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return instances
      .filter((i) =>
        status === "All" ? true : statusBucket(i.status ?? "") === status,
      )
      .filter(
        (i) =>
          !needle ||
          (i.hostname ?? "").toLowerCase().includes(needle) ||
          (i.ip ?? "").includes(needle),
      )
      .sort((a, b) =>
        sort === "name"
          ? (a.hostname ?? "").localeCompare(b.hostname ?? "")
          : new Date(b.createdAt ?? "").getTime() -
            new Date(a.createdAt ?? "").getTime(),
      );
  }, [instances, status, q, sort]);

  const allSelected =
    filtered.length > 0 && filtered.every((i) => selected.has(i.id));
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

  return (
    <Page width="wide">
      {!access.actionEnabled("instances.create") && (
        <AccessNotice>
          Instance creation is unavailable because an administrator temporarily
          disabled it.
        </AccessNotice>
      )}
      <PageHeader
        title="Instances"
        description="Every virtual private server in your workspace. Open one to connect, inspect usage, or change its configuration."
        actions={
          access.actionEnabled("instances.create") ? (
            <LinkButton href="/dashboard/instances/new" disabled={paused}>
              Create instance
            </LinkButton>
          ) : undefined
        }
      />

      {isPending ? (
        <TableSkeleton rows={6} columns={5} />
      ) : isError ? (
        <ErrorState
          title="Couldn’t load your instances"
          message={errorMessage(
            error,
            "We couldn’t load your instances. Check your connection and try again.",
          )}
          onRetry={() => {
            void refetch();
          }}
          className="max-w-2xl"
        />
      ) : instances.length === 0 ? (
        <EmptyState
          title="No instances deployed"
          body="Create a server and it will appear here with its address, status, and plan."
          action={
            access.actionEnabled("instances.create") ? (
              <LinkButton href="/dashboard/instances/new" disabled={paused}>
                Create instance
              </LinkButton>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md border border-border-secondary bg-control px-3 focus-within:border-border-hover sm:max-w-sm">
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
                onChange={(e) =>
                  setStatus(e.target.value as (typeof STATUS_FILTERS)[number])
                }
                aria-label="Filter by status"
                className="appearance-none bg-transparent pr-4 text-sm text-text focus:outline-none"
              >
                {STATUS_FILTERS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex h-9 items-center gap-2 rounded-md border border-border-secondary bg-control px-3">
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
                <span className="text-xs text-text-muted">
                  {selected.size} selected
                </span>
                <SecondaryButton
                  onClick={() => setBulk("restart")}
                  className="h-9"
                  disabled={startInstance.isPending}
                >
                  Restart
                </SecondaryButton>
                <SecondaryButton
                  onClick={() => setBulk("stop")}
                  className="h-9"
                  disabled={stopInstance.isPending}
                >
                  Stop
                </SecondaryButton>
                <button
                  type="button"
                  onClick={() => setBulk("delete")}
                  disabled={deleteInstance.isPending}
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
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((i) => {
                const isSelected = selected.has(i.id);
                return (
                  <div
                    key={i.id}
                    className={cn(
                      "rounded-lg border p-4 flex flex-col gap-3",
                      isSelected
                        ? "ring-2 ring-offset-1 ring-accent bg-nav-active/60"
                        : "border-border-subtle bg-card hover:bg-surface/40 transition-colors",
                    )}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <Link
                          href={`/dashboard/instances/${i.id}`}
                          className="block"
                        >
                          <span className="block truncate font-mono text-[13px] font-medium text-text hover:text-accent">
                            {i.hostname ?? "—"}
                          </span>
                          <span className="mt-0.5 block truncate text-[11px] text-text-muted">
                            {i.image ?? "—"}
                          </span>
                        </Link>
                      </div>
                      <InstanceMenu
                        instance={{
                          id: i.id,
                          hostname: i.hostname ?? "",
                          status: i.status ?? "",
                          ip: i.ip,
                        }}
                        onAction={(action) => runAction(i.id, action)}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <StatusDot status={i.status ?? ""} />
                        <span className="text-text-secondary truncate">
                          {i.status ?? ""}
                        </span>
                      </div>
                      <span className="truncate text-text-muted">
                        {i.ip ?? "—"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3 text-xs text-text-muted">
                      <span className="truncate">{i.plan?.name ?? "—"}</span>
                      <span>{formatDate(i.createdAt ?? "")}</span>
                    </div>
                    <div className="mt-auto flex items-center gap-2">
                      <input
                        type="checkbox"
                        aria-label={`Select ${i.hostname}`}
                        checked={isSelected}
                        onChange={(e) => toggle(e, i.id)}
                        className="h-4 w-4 cursor-pointer accent-accent"
                      />
                      {(i.status ?? "").toUpperCase() === "RUNNING" && (
                        <Link
                          href={`/dashboard/projects?deployTo=${i.id}`}
                          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-accent underline underline-offset-4"
                        >
                          Deploy app
                        </Link>
                      )}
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
        title={
          bulk === "delete"
            ? `Delete ${selected.size} instance${selected.size === 1 ? "" : "s"}?`
            : bulk === "stop"
              ? `Stop ${selected.size} instance${selected.size === 1 ? "" : "s"}?`
              : `Restart ${selected.size} instance${selected.size === 1 ? "" : "s"}?`
        }
        body={
          bulk === "delete"
            ? "All data on the selected instances is erased immediately and cannot be recovered. This action is irreversible."
            : bulk === "stop"
              ? "Selected instances will be stopped. You can start them again later."
              : "Running instances will restart; stopped ones will be brought back up."
        }
        confirmLabel={
          bulk === "delete" ? "Delete" : bulk === "stop" ? "Stop" : "Restart"
        }
        onClose={() => setBulk(null)}
        onConfirm={runBulk}
      />
    </Page>
  );
}
