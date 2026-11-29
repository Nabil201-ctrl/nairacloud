"use client";

import { Page, PageHeader, PageSection } from "@/components/app-shell/page";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import Link from "next/link";
import { LinkButton } from "@/components/dashboard";
import { Delta } from "@/components/charts/stat";
import { ChartCard } from "@/components/charts/chart-card";
import { AreaTimeSeries } from "@/components/charts/time-series";
import { TickMeter } from "@/components/charts/meters";
import { SegmentedMeter } from "@/components/charts/meters";
import { DotProgressList } from "@/components/charts/meters";
import { TickGauge } from "@/components/charts/tick-gauge";
import { UsageMeter } from "@/components/charts/meters";
import {
  formatCompact,
  formatStorageGB,
  formatMemoryMB,
  formatNetworkMB,
} from "@/lib/format";
import { useUsageSummary, type UsageSummary } from "@/features/usage/usage";
import { useUsageSeries, type UsageSeries } from "@/features/usage/usage";
import { useUsageHealth, type UsageHealth } from "@/features/usage/usage";
import { useInstances, type Instance } from "@/features/instances/instances";
import { useProjects, type Project } from "@/features/projects/projects";
import { Icon } from "@/components/shared/icon";
import { cn } from "@/lib/utils";

function isActive(status: string | null): boolean {
  const key = (status ?? "").trim().toUpperCase();
  return [
    "RUNNING",
    "CREATING",
    "BOOTING",
    "RESTARTING",
    "REBUILDING",
    "WAITLISTED",
  ].includes(key);
}

function toCpuSeries(series: UsageSeries | null | undefined) {
  if (!series) return [];
  const byLabel = new Map<string, number>();
  for (const p of series.points) {
    const prev = byLabel.get(p.label) ?? 0;
    byLabel.set(p.label, prev + p.cpuPct);
  }
  return Array.from(byLabel.entries()).map(([label, cpuPct]) => ({
    date: label,
    cpu: cpuPct,
  }));
}

function toRamSeries(series: UsageSeries | null | undefined) {
  if (!series) return [];
  const byLabel = new Map<string, number>();
  for (const p of series.points) {
    const prev = byLabel.get(p.label) ?? 0;
    byLabel.set(p.label, prev + p.ramMb);
  }
  return Array.from(byLabel.entries()).map(([label, ramMb]) => ({
    date: label,
    ram: ramMb,
  }));
}

function statusCounts(instances: Instance[]) {
  const counts: Record<string, number> = {};
  for (const i of instances) {
    const key = (i.status ?? "UNKNOWN").toUpperCase();
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

export function Overview() {
  const {
    data: summary,
    isPending: summaryPending,
    refetch: refetchSummary,
  } = useUsageSummary();
  const { data: series, isPending: seriesPending } = useUsageSeries();
  const { data: health, isPending: healthPending } = useUsageHealth();
  const { data: instanceList, isPending: instancesPending } = useInstances();
  const { data: projectList, isPending: projectsPending } = useProjects();

  const instances = instanceList?.items ?? [];
  const projects: Project[] = projectList ?? [];
  const running = instances.filter((i: Instance) => isActive(i.status)).length;
  const total = instances.length;
  const summaryPoints = summary?.last24h ?? [];
  const avgCpu =
    summaryPoints.reduce(
      (s: number, r: { _avg: { cpuPct: number } }) => s + (r._avg.cpuPct ?? 0),
      0,
    ) / Math.max(1, summaryPoints.length);
  const avgRam =
    summaryPoints.reduce(
      (s: number, r: { _avg: { ramMb: number } }) => s + (r._avg.ramMb ?? 0),
      0,
    ) / Math.max(1, summaryPoints.length);
  const counts = statusCounts(instances);
  const cpuPoints = toCpuSeries(series ?? undefined);
  const ramPoints = toRamSeries(series ?? undefined);

  const loading =
    summaryPending ||
    seriesPending ||
    healthPending ||
    instancesPending ||
    projectsPending;
  if (loading && !summary && !series && !health && !instanceList) {
    return (
      <Page width="wide">
        <PageHeader title="Overview" description="Your fleet at a glance." />
        <div
          className="grid gap-6 sm:grid-cols-3 lg:grid-cols-4"
          aria-busy="true"
        >
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <div
              key={i}
              className="rounded-lg border border-border-subtle bg-card p-5"
            >
              <div className="space-y-3">
                <div className="h-4 w-1/3 rounded bg-surface" />
                <div className="h-8 w-full rounded-lg bg-surface" />
                <div className="h-4 w-3/4 rounded bg-surface" />
              </div>
            </div>
          ))}
        </div>
      </Page>
    );
  }

  return (
    <Page width="wide">
      <PageHeader title="Overview" description="Your fleet at a glance." />

      {/* ── Unified buy → run flow ─────────────────────────────── */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="hover:bg-surface/40 transition-colors">
          <CardHeader>
            <CardTitle className="text-sm font-medium">
              1 · Buy an instance
            </CardTitle>
            <CardDescription>
              Provision the compute your app will run on.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Pick a plan, image, and region. You pay in NGN and own the server.
            </p>
            <div className="mt-4 flex items-center gap-2">
              <LinkButton href="/dashboard/instances/new">
                Create instance
              </LinkButton>
            </div>
          </CardContent>
        </Card>
        <Card className="hover:bg-surface/40 transition-colors">
          <CardHeader>
            <CardTitle className="text-sm font-medium">
              2 · Deploy your app
            </CardTitle>
            <CardDescription>
              Push code onto a running instance you already bought.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Create a project, choose your instance as the deploy target, and
              deploy. Redeploy or rollback anytime.
            </p>
            <div className="mt-4 flex items-center gap-2">
              <LinkButton href="/dashboard/projects">New project</LinkButton>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── Stat cards ───────────────────────────────────────── */}
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Icon name="layers" size="sm" /> Instances
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-x-2 gap-y-1">
              <span className="text-2xl font-medium tracking-tight tabular-nums">
                {total}
              </span>
              <span className="text-sm text-muted-foreground tabular-nums">
                total
              </span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Icon name="activity" size="sm" /> Running
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-x-2 gap-y-1">
              <span className="text-2xl font-medium tracking-tight tabular-nums">
                {running}
              </span>
              <span className="text-sm text-muted-foreground tabular-nums">
                of total
              </span>
            </div>
            <TickMeter
              value={total > 0 ? running / total : 0}
              color="success"
              showLabel={false}
              height={20}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Icon name="cpu" size="sm" /> Avg CPU
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-x-2 gap-y-1">
              <span className="text-2xl font-medium tracking-tight tabular-nums">
                {Math.round(avgCpu)}
              </span>
              <span className="text-sm text-muted-foreground tabular-nums">
                %
              </span>
            </div>
            <UsageMeter used={avgCpu} limit={100} label="CPU utilisation" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Icon name="database" size="sm" /> Avg RAM
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-x-2 gap-y-1">
              <span className="text-2xl font-medium tracking-tight tabular-nums">
                {formatMemoryMB(avgRam)}
              </span>
            </div>
            <UsageMeter used={avgRam} limit={1024} label="Of 1 GB plan" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Icon name="database" size="sm" /> Storage
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-x-2 gap-y-1">
              <span className="text-2xl font-medium tracking-tight tabular-nums">
                {formatStorageGB(
                  instances.reduce(
                    (s: number, i: Instance) =>
                      s + (i.allocatedStorageGb ?? i.plan?.storageGb ?? 0),
                    0,
                  ),
                )}
              </span>
              <span className="text-sm text-muted-foreground tabular-nums">
                GB
              </span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Icon name="network" size="sm" /> Network
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-x-2 gap-y-1">
              <span className="text-2xl font-medium tracking-tight tabular-nums">
                {formatNetworkMB(
                  instances.reduce(
                    (s: number, i: Instance) => s + (i.usage?.bandwidth ?? 0),
                    0,
                  ),
                )}
              </span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Icon name="gauge" size="sm" /> Monthly
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-x-2 gap-y-1">
              <span className="text-2xl font-medium tracking-tight tabular-nums">
                ₦
                {formatCompact(
                  instances.reduce(
                    (s: number, i: Instance) => s + (i.plan?.priceNgn ?? 0),
                    0,
                  ),
                )}
              </span>
              <span className="text-sm text-muted-foreground tabular-nums">
                NGN
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── Charts ───────────────────────────────────────────── */}
      <div className="grid gap-10 grid-cols-1">
        <ChartCard
          title="CPU usage"
          icon="cpu"
          loading={seriesPending}
          skeletonHeight={340}
        >
          {series ? (
            <AreaTimeSeries
              data={cpuPoints.length ? cpuPoints : [{ date: "–", cpu: 0 }]}
              series={[{ key: "cpu", label: "CPU %", color: "brand" }]}
              xKey="date"
              height={340}
              format={(v) => `${v}%`}
            />
          ) : null}
        </ChartCard>
        <ChartCard
          title="RAM usage"
          icon="database"
          loading={seriesPending}
          skeletonHeight={340}
        >
          {series ? (
            <AreaTimeSeries
              data={ramPoints.length ? ramPoints : [{ date: "–", ram: 0 }]}
              series={[{ key: "ram", label: "RAM MB", color: "chart-2" }]}
              xKey="date"
              height={340}
              format={(v) => `${Math.round(v)} MB`}
            />
          ) : null}
        </ChartCard>
        <ChartCard
          title="Instance status"
          icon="layers"
          loading={instancesPending}
          skeletonHeight={280}
        >
          <SegmentedMeter
            segments={[
              {
                key: "running",
                label: "Running",
                value: counts["RUNNING"] ?? 0,
                color: "success",
              },
              {
                key: "stopped",
                label: "Stopped",
                value: counts["STOPPED"] ?? 0,
                color: "chart-5",
              },
              {
                key: "creating",
                label: "Creating",
                value: counts["CREATING"] ?? 0,
                color: "chart-1",
              },
              {
                key: "error",
                label: "Error",
                value: counts["ERROR"] ?? 0,
                color: "destructive",
              },
            ]}
            format={(v) => v.toString()}
          />
        </ChartCard>
      </div>

      {/* ── Fleet health ─────────────────────────────────────── */}
      <div className="mt-10 grid gap-8 sm:grid-cols-3 lg:grid-cols-4">
        {health?.instances.map(
          (inst: {
            instanceId: string;
            hostname: string | null;
            status: string | null;
            running: boolean | null;
            runningServices: number | null;
            totalServices: number | null;
          }) => {
            const healthy =
              (inst.status ?? "").toUpperCase() === "RUNNING" && inst.running;
            return (
              <ChartCard
                key={inst.instanceId}
                title={inst.hostname || inst.instanceId}
                loading={healthPending}
                error={health ? null : "Health unavailable"}
                skeletonHeight={180}
              >
                <div className="grid grid-cols-2 gap-4 pt-3">
                  <div className="col-span-2 flex items-center justify-between p-4 rounded-lg border border-border-subtle bg-surface">
                    <span className="text-xs text-muted-foreground">
                      Status
                    </span>
                    <span
                      className={cn(
                        healthy ? "text-success" : "text-muted-foreground",
                        "text-xs font-medium",
                      )}
                    >
                      {inst.status || "—"}
                    </span>
                  </div>
                  <div className="col-span-1 flex items-center justify-end p-4 rounded-lg border border-border-subtle bg-surface">
                    <span className="text-xs text-muted-foreground">
                      Services
                    </span>
                    <span className="text-xs font-medium text-foreground tabular-nums">
                      {inst.runningServices ?? 0}/{inst.totalServices ?? 0}
                    </span>
                  </div>
                  <div className="col-span-2 flex items-center justify-between p-4 rounded-lg border border-border-subtle bg-surface">
                    <span className="text-xs text-muted-foreground">
                      Health
                    </span>
                    <TickGauge
                      value={healthy ? 1 : 0.4}
                      size={110}
                      color={healthy ? "success" : "destructive"}
                    />
                  </div>
                </div>
              </ChartCard>
            );
          },
        )}
        {health?.instances.length === 0 && (
          <div className="col-span-full rounded-lg border border-border-subtle bg-card p-12 text-center">
            <p className="text-sm text-text-muted">
              No instances yet. Deploy your first server to see fleet health.
            </p>
          </div>
        )}
      </div>

      {/* ── Usage by instance ────────────────────────────────── */}
      <ChartCard
        title="Usage by instance (last 24h)"
        icon="analytics"
        loading={summaryPending}
        skeletonHeight={340}
      >
        {summary ? (
          <DotProgressList
            items={summary.last24h.map(
              (r: { instanceId: string; _avg: { cpuPct: number } }) => ({
                key: r.instanceId,
                label:
                  summary.instances.find((i) => i.instanceId === r.instanceId)
                    ?.hostname || r.instanceId.slice(0, 8),
                value: r._avg.cpuPct ?? 0,
              }),
            )}
            format={(v) => `${v.toFixed(1)}%`}
            color="chart-1"
          />
        ) : null}
      </ChartCard>

      {/* ── Your projects (deploy + run) ────────────────────────────── */}
      <PageSection
        title="Your projects"
        description="Apps deployed onto your NairaCloud instances."
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.length === 0 ? (
            <div className="col-span-full rounded-xl border border-border bg-card p-6">
              <p className="text-sm text-text-muted">
                No projects yet.{" "}
                <Link
                  href="/dashboard/projects"
                  className="text-accent hover:underline"
                >
                  Create your first project
                </Link>{" "}
                and deploy it onto a running instance.
              </p>
            </div>
          ) : (
            projects.map((p) => (
              <Card
                key={p.id}
                className="hover:bg-surface/40 transition-colors"
              >
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium truncate">
                    {p.name}
                  </CardTitle>
                  <Link
                    href={`/dashboard/deployments?projectId=${p.id}`}
                    className="text-xs text-muted-foreground hover:text-accent"
                  >
                    View deployments
                  </Link>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-text-muted">Runtime</span>
                      <span className="font-mono">{p.runtime}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-text-muted">Repository</span>
                      <span className="truncate font-mono">{p.repository}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-text-muted">Branch</span>
                      <span className="font-mono">{p.branch}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-text-muted">Target instance</span>
                      <span className="font-mono">
                        {p.targetInstanceId ?? "—"}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </PageSection>

      {/* ── Refresh ──────────────────────────────────────────── */}
      <div className="mt-10 flex items-center justify-between">
        <button
          onClick={() => refetchSummary()}
          className="text-xs text-muted-foreground hover:text-accent underline underline-offset-4"
        >
          Refresh
        </button>
        <span className="text-xs text-text-muted">
          Data refreshes automatically.
        </span>
      </div>
    </Page>
  );
}
