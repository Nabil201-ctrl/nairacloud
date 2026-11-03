import type { ReactNode } from "react";
import Link from "next/link";
import { StatusDot, PriceTag, EmptyState } from "@nairacloud/ui";
import { InstanceMenu } from "@/components/instance-menu";
import { apiServer as api } from "@/lib/api-server";
import { Icon, LinkButton, PageHeader } from "@/components/dashboard";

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
  quarantine?: { active?: boolean } | null;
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
    quarantine: (raw.quarantine as Instance["quarantine"]) ?? null,
  };
}

function isActiveStatus(status: string): boolean {
  const key = status.trim().toUpperCase();
  return ["RUNNING", "CREATING", "BOOTING", "RESTARTING", "REBUILDING", "WAITLISTED"].includes(key);
}

function formatDate(iso: string): string {
  const value = new Date(iso);
  if (Number.isNaN(value.getTime())) return "—";
  return value.toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" });
}

function Metric({ label, value, detail, href }: { label: string; value: ReactNode; detail?: string; href?: string }) {
  const content = (
    <>
      <p className="text-xs font-medium text-text-muted">{label}</p>
      <p className="mt-2 font-mono text-[22px] font-medium leading-none tracking-tight text-text tabular-nums">{value}</p>
      {detail ? <p className="mt-2 text-xs text-text-muted">{detail}</p> : null}
    </>
  );
  return href ? (
    <Link href={href} className="block rounded-md p-5 transition-colors hover:bg-surface/60">
      {content}
    </Link>
  ) : (
    <div className="p-5">{content}</div>
  );
}

export default async function OverviewPage() {
  const [insts, pl, me] = await Promise.all([
    api().get("/v1/instances") as Promise<{
      items: Record<string, unknown>[];
      meta: { page: number; limit: number; total: number };
    }>,
    api().get("/v1/plans") as Promise<Plan[]>,
    api().get("/v1/auth/me") as Promise<{ name: string | null; email: string }>,
  ]);

  const instances = (insts.items ?? []).map(normalizeInstance);
  const plans = pl ?? [];
  const name = me?.name?.trim() || me?.email?.split("@")[0] || null;

  const running = instances.filter((i) => isActiveStatus(i.status));
  const matchPlan = (plan: string) =>
    plans.find((p) => p.name === plan || p.slug === plan.toLowerCase() || p.name.toLowerCase() === plan.toLowerCase());

  const monthlySpend = running.reduce((sum, i) => sum + (matchPlan(i.plan)?.priceNgn ?? 0), 0);
  const totalStorage = running.reduce((sum, i) => sum + (matchPlan(i.plan)?.storageGb ?? 0), 0);
  const clusterCpu = Math.round(running.reduce((sum, i) => sum + i.usage.cpu, 0) / Math.max(running.length, 1));
  const clusterRam = running.reduce((sum, i) => sum + i.usage.ram, 0);
  const clusterDisk = running.reduce((sum, i) => sum + i.usage.disk, 0);

  const attention = instances.filter((i) => {
    const status = i.status.toUpperCase();
    return i.quarantine?.active || ["ERROR", "FAILED", "DEGRADED", "SUSPENDED", "PAUSED"].includes(status);
  });

  return (
    <div className="space-y-7">
      <PageHeader
        title={`${name ? `${name}'s fleet` : "Your fleet"}`}
        description="Every instance, its state, and what it costs each month. Open one to connect or change it."
        actions={
          <LinkButton href="/dashboard/instances/new">
            <Icon name="plus" size={14} weight="bold" /> Create instance
          </LinkButton>
        }
      />

      {attention.length > 0 ? (
        <section aria-labelledby="attention-title" className="rounded-lg border border-warning/30 bg-warning/5 p-4">
          <div className="flex items-start gap-3">
            <Icon name="warning" size={18} weight="fill" className="mt-0.5 shrink-0 text-warning" />
            <div className="min-w-0 flex-1">
              <p id="attention-title" className="text-sm font-medium text-text">
                {attention.length} instance{attention.length === 1 ? " needs" : "s need"} attention
              </p>
              <ul className="mt-2 space-y-1.5">
                {attention.slice(0, 3).map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                    <Link href={`/dashboard/instances/${i.id}`} className="font-mono text-text underline decoration-border-hover underline-offset-4 hover:text-accent">
                      {i.hostname}
                    </Link>
                    <StatusDot status={i.status} />
                    <span className="text-text-muted">
                      {i.quarantine?.active
                        ? "Quarantined. Contact support to appeal."
                        : i.status.toUpperCase() === "PAUSED" || i.status.toUpperCase() === "SUSPENDED"
                          ? "Paused. Renew the subscription."
                          : "Open the instance for details."}
                    </span>
                  </li>
                ))}
              </ul>
              {attention.length > 3 ? (
                <Link href="/dashboard/instances" className="mt-2 inline-block text-xs font-medium text-accent hover:text-accent-hover">
                  View all affected instances
                </Link>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      <section aria-label="Fleet summary" className="grid grid-cols-1 divide-y divide-border-subtle rounded-lg border border-border-subtle bg-card sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        <Metric
          label="Running instances"
          value={
            <>
              {running.length}
              <span className="ml-1 text-sm font-normal text-text-muted">of {instances.length}</span>
            </>
          }
          detail={instances.length === 0 ? "Nothing deployed yet" : `${attention.length} need attention`}
          href="/dashboard/instances"
        />
        <Metric label="Monthly run rate" value={<PriceTag amount={monthlySpend} />} detail="Active plans only" href="/dashboard/billing" />
        <Metric label="Allocated storage" value={`${totalStorage} GB`} detail="Across running instances" href="/dashboard/usage" />
        <Metric label="Billing" value="Review" detail="Subscriptions and invoices" href="/dashboard/billing" />
      </section>

      <section aria-labelledby="instances-title">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <h2 id="instances-title" className="text-base font-semibold text-text">Instances</h2>
            <p className="mt-0.5 text-xs text-text-muted">{instances.length === 0 ? "Deploy your first server to get started." : `${instances.length} total, newest first.`}</p>
          </div>
          {instances.length > 0 ? (
            <Link href="/dashboard/instances" className="text-xs font-medium text-text-muted transition-colors hover:text-text">
              View all
            </Link>
          ) : null}
        </div>

        {instances.length === 0 ? (
          <EmptyState
            title="No instances yet"
            body="Deploy a server and it will appear here with its address, status, and monthly cost."
            icon={<Icon name="computerTower" size={30} weight="duotone" />}
            action={<LinkButton href="/dashboard/instances/new">Create instance</LinkButton>}
          />
        ) : (
          <div className="overflow-hidden rounded-lg border border-border-subtle">
            <table className="w-full table-fixed border-collapse text-left">
              <caption className="sr-only">Your cloud instances</caption>
              <thead className="bg-surface/50">
                <tr className="border-b border-border-subtle text-xs text-text-muted">
                  <th scope="col" className="w-[38%] px-4 py-2.5 font-medium sm:w-[30%]">Instance</th>
                  <th scope="col" className="w-[22%] px-4 py-2.5 font-medium">Status</th>
                  <th scope="col" className="hidden w-[16%] px-4 py-2.5 font-medium md:table-cell">Plan</th>
                  <th scope="col" className="hidden w-[20%] px-4 py-2.5 font-medium lg:table-cell">Address</th>
                  <th scope="col" className="hidden w-[12%] px-4 py-2.5 font-medium xl:table-cell">Created</th>
                  <th scope="col" className="w-12 px-2 py-2.5"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-faint">
                {instances.slice(0, 8).map((i) => {
                  const plan = matchPlan(i.plan);
                  return (
                    <tr key={i.id} className="group transition-colors hover:bg-surface/40">
                      <td className="min-w-0 px-4 py-3">
                        <Link href={`/dashboard/instances/${i.id}`} className="flex min-w-0 items-center gap-2.5">
                          <Icon name="terminalWindow" size={15} className="shrink-0 text-text-muted" />
                          <span className="min-w-0">
                            <span className="block truncate font-mono text-[13px] font-medium text-text">{i.hostname}</span>
                            <span className="mt-0.5 block truncate text-[11px] text-text-muted md:hidden">{i.plan || i.os || "Instance"}</span>
                          </span>
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <StatusDot status={i.status} />
                        {i.quarantine?.active ? <span className="mt-0.5 block text-[11px] text-danger">Quarantined</span> : null}
                      </td>
                      <td className="hidden px-4 py-3 md:table-cell">
                        <span className="block truncate text-xs text-text-secondary">{i.plan || "—"}</span>
                        <span className="mt-0.5 block truncate text-[11px] text-text-muted">
                          {plan ? `${plan.cpu} vCPU / ${plan.ramMb >= 1024 ? `${plan.ramMb / 1024} GB` : `${plan.ramMb} MB`}` : i.os || "—"}
                        </span>
                      </td>
                      <td className="hidden px-4 py-3 lg:table-cell">
                        <span className="block truncate font-mono text-xs text-text-secondary">{i.ip || "—"}</span>
                      </td>
                      <td className="hidden px-4 py-3 text-xs text-text-muted xl:table-cell">{formatDate(i.createdAt)}</td>
                      <td className="px-2 py-3 text-right">
                        <InstanceMenu instance={i} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {instances.length > 8 ? (
              <div className="border-t border-border-subtle px-4 py-2.5 text-right">
                <Link href="/dashboard/instances" className="text-xs font-medium text-accent hover:text-accent-hover">
                  View all {instances.length} instances
                </Link>
              </div>
            ) : null}
          </div>
        )}
      </section>

      <section aria-labelledby="usage-title">
        <h2 id="usage-title" className="mb-3 text-base font-semibold text-text">Fleet usage</h2>
        <div className="overflow-hidden rounded-lg border border-border-subtle bg-card">
          <dl className="divide-y divide-border-faint">
            <div className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
              <dt className="w-40 shrink-0 text-xs text-text-muted">Average CPU</dt>
              <dd className="font-mono text-sm text-text tabular-nums">{clusterCpu}%</dd>
              <dd className="text-xs text-text-muted sm:ml-auto">{running.length} of {instances.length} running</dd>
            </div>
            <div className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
              <dt className="w-40 shrink-0 text-xs text-text-muted">RAM in use</dt>
              <dd className="font-mono text-sm text-text tabular-nums">{Math.round(clusterRam / 1024)} GB</dd>
              <dd className="text-xs text-text-muted sm:ml-auto">Across running instances</dd>
            </div>
            <div className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
              <dt className="w-40 shrink-0 text-xs text-text-muted">Disk in use</dt>
              <dd className="font-mono text-sm text-text tabular-nums">{clusterDisk} GB</dd>
              <dd className="text-xs text-text-muted sm:ml-auto">Allocated across running instances</dd>
            </div>
          </dl>
        </div>
      </section>
    </div>
  );
}
