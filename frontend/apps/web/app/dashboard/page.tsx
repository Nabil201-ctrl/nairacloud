"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { StatusDot, PriceTag, EmptyState } from "@nairacloud/ui";
import { InstanceMenu } from "@/components/instance-menu";
import { ArrowRight, Plus, TerminalWindow } from "@phosphor-icons/react";
import { api } from "@/lib/api";
import { DashCard, PageHeader, PrimaryButton, LinkButton } from "@/components/dashboard";
import { ResourceBar } from "./components/charts";

type Instance = {
  id: string;
  hostname: string;
  status: string;
  plan: string;
  ip: string;
  node: string;
  region: string;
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
  const node = raw.node;
  const usage = raw.usage as Instance["usage"] | undefined;
  return {
    id: String(raw.id ?? ""),
    hostname: String(raw.hostname ?? ""),
    status: String(raw.status ?? ""),
    plan: planNameOf(raw.plan),
    ip: String(raw.ip ?? ""),
    node: typeof node === "string" ? node : String((node as { name?: string } | null)?.name ?? ""),
    region: String(raw.region ?? (node as { region?: string } | null)?.region ?? ""),
    os: String(raw.os ?? raw.image ?? ""),
    createdAt: String(raw.createdAt ?? ""),
    expiresAt: String(raw.expiresAt ?? ""),
    usage: usage ?? { cpu: 0, ram: 0, disk: 0 },
  };
}

function isActiveStatus(status: string): boolean {
  return ["Running", "RUNNING", "Creating", "CREATING", "BOOTING", "RESTARTING", "REBUILDING"].includes(status);
}

export default function OverviewPage() {
  const router = useRouter();
  const [instances, setInstances] = useState<Instance[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [balance, setBalance] = useState(0);
  const [displayName, setDisplayName] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const [insts, wallet, pl, me] = await Promise.all([
          api().get("/v1/instances") as Promise<{ items: Record<string, unknown>[]; meta: { page: number; limit: number; total: number } }>,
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
      }
    };
    void load();
  }, []);

  const matchPlan = (name: string) =>
    plans.find((p) => p.name === name || p.slug === name.toLowerCase() || p.name.toLowerCase() === name.toLowerCase());

  const running = instances.filter((i) => isActiveStatus(i.status));

  const monthlySpend = useMemo(
    () => running.reduce((sum, i) => sum + (matchPlan(i.plan)?.priceNgn ?? 0), 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [running, plans],
  );

  const gauges = useMemo(() => {
    if (running.length === 0) return { cpu: 0, ram: 0, disk: 0 };
    const sum = (k: "cpu" | "ram" | "disk") => running.reduce((a, i) => a + i.usage[k], 0) / running.length;
    return { cpu: sum("cpu"), ram: sum("ram"), disk: sum("disk") };
  }, [running]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${greeting()}${displayName ? `, ${displayName}` : ""}`}
        description="Here is what is happening with your infrastructure today."
        actions={
          <PrimaryButton onClick={() => router.push("/dashboard/instances/new")}>
            <Plus size={14} weight="bold" /> Deploy Instance
          </PrimaryButton>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <DashCard>
          <p className="text-[13px] text-text-muted">Active instances</p>
          <p className="mt-2 text-[22px] font-medium tracking-tight text-white">
            {running.length}
            <span className="ml-1 text-[13px] font-normal text-text-muted">/ {instances.length}</span>
          </p>
        </DashCard>

        <DashCard>
          <p className="text-[13px] text-text-muted">Monthly run rate</p>
          <p className="mt-2 font-mono text-[22px] font-medium tracking-tight text-white">
            <PriceTag amount={monthlySpend} />
          </p>
        </DashCard>

        <DashCard>
          <p className="text-[13px] text-text-muted">Wallet balance</p>
          <p className="mt-2 font-mono text-[22px] font-medium tracking-tight text-white">
            <PriceTag amount={balance} />
          </p>
          <a
            href="/dashboard/billing/wallet"
            className="mt-2 inline-flex items-center gap-1 text-[12px] text-text-secondary transition-colors hover:text-white"
          >
            Top up <ArrowRight size={12} />
          </a>
        </DashCard>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-medium text-white">Recent instances</h2>
            {instances.length > 0 ? (
              <a href="/dashboard/instances" className="text-[12px] text-text-muted transition-colors hover:text-text-secondary">
                View all →
              </a>
            ) : null}
          </div>

          {instances.length === 0 ? (
            <EmptyState
              title="No instances deployed"
              body="Get your first cloud server online in minutes."
              action={
                <PrimaryButton onClick={() => router.push("/dashboard/instances/new")}>
                  Deploy instance
                </PrimaryButton>
              }
            />
          ) : (
            <DashCard padding={false} className="overflow-hidden">
              <ul className="divide-y divide-border-faint">
                {instances.slice(0, 5).map((i) => {
                  const plan = matchPlan(i.plan);
                  return (
                    <li
                      key={i.id}
                      className="flex flex-col justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-surface-hover/50 sm:flex-row sm:items-center"
                    >
                      <div
                        className="flex min-w-0 cursor-pointer items-center gap-3"
                        onClick={() => router.push(`/dashboard/instances/${i.id}`)}
                      >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border-subtle bg-surface">
                          <TerminalWindow size={16} className="text-text-muted" />
                        </div>
                        <div className="min-w-0">
                          <div className="mb-0.5 flex items-center gap-2">
                            <p className="truncate font-mono text-[13px] font-medium text-white transition-colors hover:text-accent">
                              {i.hostname}
                            </p>
                            <StatusDot
                              status={i.status as "Running" | "Stopped" | "Error" | "Suspended" | "Creating" | "Paused"}
                            />
                          </div>
                          <p className="flex gap-2 font-mono text-[11px] text-text-muted">
                            <span>{i.plan}</span>
                            <span aria-hidden>·</span>
                            <span>{i.os}</span>
                            <span aria-hidden className="hidden sm:inline">
                              ·
                            </span>
                            <span className="hidden sm:inline">{plan ? `${plan.cpu}vCPU` : "—"}</span>
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-4 sm:justify-end">
                        <div className="hidden text-right font-mono text-[11px] text-text-muted lg:block">
                          <p className="text-text-secondary">{i.ip || "—"}</p>
                          <p>{i.region || "Nigeria"}</p>
                        </div>
                        <InstanceMenu instance={i} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </DashCard>
          )}
        </div>

        <div className="space-y-3">
          <h2 className="text-[14px] font-medium text-white">Compute utilization</h2>
          <DashCard className="space-y-5">
            <ResourceBar label="CPU average" pct={gauges.cpu} />
            <ResourceBar label="RAM average" pct={gauges.ram} color="var(--info)" />
            <ResourceBar label="Storage average" pct={gauges.disk} color="var(--warning)" />
          </DashCard>

          <DashCard>
            <h3 className="text-[13px] font-medium text-white">Monthly run rate</h3>
            <p className="mt-2 text-[13px] leading-relaxed text-text-muted">
              Active instances are billed at about{" "}
              <strong className="font-mono font-medium text-white">
                <PriceTag amount={monthlySpend} />
              </strong>{" "}
              per month based on your current plans.
            </p>
            <LinkButton href="/dashboard/usage" variant="secondary" className="mt-3 h-8 text-[12px]">
              View usage <ArrowRight size={12} />
            </LinkButton>
          </DashCard>
        </div>
      </div>
    </div>
  );
}
