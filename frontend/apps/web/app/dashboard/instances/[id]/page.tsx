"use client";

import { Suspense, memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { StatusDot, CopyField, EmptyState, Skeleton } from "@nairacloud/ui";
import { ArrowLeft, Play, Stop, ArrowClockwise, TerminalWindow, HardDrive, ShieldCheck, ShieldWarning, Pulse, GearSix, HardDrives } from "@phosphor-icons/react";
import { toast } from "sonner";
import { io, type Socket } from "socket.io-client";
import { api } from "@/lib/api";
import { notifyError } from "@/lib/notify-error";
import { platformBySlug } from "@/lib/catalog";
import {
  resolveInstanceSshHost,
  resolveInstanceSshPort,
  sshAliasCommand,
  sshCommand,
  sshConfigInstallCommand,
  sshCopyIdCommand,
  type InstanceSshSource,
} from "@/lib/instance-ssh";
import { isMarketplaceAppImage } from "@/lib/catalog";
import { useInstanceRealtime } from "@/hooks/use-instance-realtime";
import { useRefreshOnFocus } from "@/hooks/use-refresh-on-focus";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  PrimaryButton,
  SecondaryButton,
  DashCard,
  SegmentedControl,
  SmoothBarChart,
  type ChartPoint,
} from "@/components/dashboard";

type SiteRoute = {
  label: string;
  originPort: number;
  hostname: string;
  url: string;
  sslipHostname?: string | null;
  sslipUrl?: string | null;
  customDomains?: string[];
};

type Instance = {
  id: string;
  hostname: string;
  status: string;
  plan: string;
  ip: string;
  /** Node public IPv6, if any. */
  ipv6?: string | null;
  sshHost: string;
  sshPort: number;
  /** Ports this instance publishes: `{ hostPort, containerPort }`. First entry is the SSH mapping. */
  portMappings?: Array<{ hostPort: number; containerPort: number }> | undefined;
  customDomains?: string[] | undefined;
  websiteUrl?: string | undefined;
  webOriginPort?: number | undefined;
  /** HTTP sites on this instance (label → Host + origin port). */
  routes?: SiteRoute[] | undefined;
  os: string;
  createdAt: string;
  expiresAt: string;
  autoRenew: boolean;
  authMethod: "ssh-key" | "password";
  rootPassword?: string;
  sshKeyId?: string | null;
  uptimeSeconds?: number | null;
  activeUsersCount?: number;
  activeUsersUpdatedAt?: string | null;
  allocatedCpu?: number | null;
  allocatedRamMb?: number | null;
  allocatedStorageGb?: number | null;
  appUrl?: string | null;
  installedApp?: {
    slug: string;
    name?: string | null;
    installId: string;
    routeLabel: string;
    originPort: number;
    installedAt?: string | null;
  } | null;
  usage: { cpu: number; ram: number; disk: number };
  quarantine?: {
    active?: boolean;
    reason?: string;
    quarantinedAt?: string;
    appealDeadline?: string | null;
    source?: string;
  } | null;
};
type Plan = { id: string; slug: string; name: string; description: string; cpu: number; ramMb: number; storageGb: number; priceNgn: number; status: string };

type MetricPoint = {
  timestamp: string;
  cpuPct: number;
  ramMb: number;
  diskGb: number;
  networkMb: number;
};

const TABS = [
  { id: "Overview", icon: HardDrives },
  { id: "Console", icon: TerminalWindow },
  { id: "Metrics", icon: Pulse },
  { id: "Networking", icon: ShieldCheck },
  { id: "Backups", icon: HardDrive },
  { id: "Settings", icon: GearSix },
] as const;
type Tab = (typeof TABS)[number]["id"];

function normalizeInstance(raw: Record<string, unknown>): Instance {
  const plan = raw.plan;
  const subscription = raw.subscription as { nextBillingDate?: string } | null | undefined;
  const usage = raw.usage as Instance["usage"] | undefined;
  const privateIp = String(raw.ip ?? "");
  const sshHost = resolveInstanceSshHost(raw as InstanceSshSource);
  const sshPort = resolveInstanceSshPort(raw as InstanceSshSource);
  return {
    id: String(raw.id ?? ""),
    hostname: String(raw.hostname ?? ""),
    status: String(raw.status ?? raw.containerStatus ?? ""),
    plan: typeof raw.plan === "string" ? raw.plan : String((raw.plan as { name?: string } | null)?.name ?? ""),
    ip: privateIp,
    ipv6: typeof raw.ipv6 === "string" ? raw.ipv6 : null,
    sshHost,
    sshPort,
    portMappings: normalizePortMappings(raw.portMappings),
    os: String(raw.actualImage ?? raw.os ?? raw.image ?? "").replace(/^nairacloud\/bootstrap:/, ""),
    customDomains: Array.isArray(raw.customDomains)
      ? (raw.customDomains as unknown[]).map((d) => String(d)).filter(Boolean)
      : [],
    websiteUrl: raw.websiteUrl ? String(raw.websiteUrl) : undefined,
    webOriginPort: typeof raw.webOriginPort === "number" ? raw.webOriginPort : 80,
    routes: normalizeRoutes(raw.routes),
    createdAt: String(raw.createdAt ?? ""),
    expiresAt: String(raw.expiresAt ?? subscription?.nextBillingDate ?? ""),
    autoRenew: Boolean(raw.autoRenew ?? true),
    authMethod: raw.authMethod === "password" ? "password" : "ssh-key",
    rootPassword: String(raw.rootPassword ?? ""),
    sshKeyId: (raw.sshKeyId as unknown as string | null) ?? null,
    uptimeSeconds: typeof raw.uptimeSeconds === "number" ? raw.uptimeSeconds : null,
    activeUsersCount: typeof raw.activeUsersCount === "number" ? raw.activeUsersCount : 0,
    activeUsersUpdatedAt: raw.activeUsersUpdatedAt ? String(raw.activeUsersUpdatedAt) : null,
    allocatedCpu: typeof raw.allocatedCpu === "number" ? raw.allocatedCpu : null,
    allocatedRamMb: typeof raw.allocatedRamMb === "number" ? raw.allocatedRamMb : null,
    allocatedStorageGb: typeof raw.allocatedStorageGb === "number" ? raw.allocatedStorageGb : null,
    appUrl: raw.appUrl ? String(raw.appUrl) : null,
    // exactOptionalPropertyTypes: never assign bare undefined for optional fields.
    installedApp: normalizeInstalledApp(raw.installedApp),
    usage: usage ?? { cpu: 0, ram: 0, disk: 0 },
    quarantine: normalizeQuarantine(raw.quarantine),
  };
}

function normalizeInstalledApp(
  raw: unknown,
): NonNullable<Instance["installedApp"]> | null {
  if (!raw || typeof raw !== "object") return null;
  const a = raw as Record<string, unknown>;
  const installId = String(a.installId ?? a.routeLabel ?? "").trim();
  const slug = String(a.slug ?? "").trim();
  if (!installId || !slug) return null;
  return {
    slug,
    name: a.name ? String(a.name) : null,
    installId,
    routeLabel: String(a.routeLabel ?? installId),
    originPort: typeof a.originPort === "number" ? a.originPort : 80,
    installedAt: a.installedAt ? String(a.installedAt) : null,
  };
}

function normalizeQuarantine(raw: unknown): Exclude<Instance["quarantine"], undefined> {
  const q = raw as
    | { active?: unknown; reason?: unknown; quarantinedAt?: unknown; appealDeadline?: unknown; source?: unknown }
    | null
    | undefined;
  if (!q) return null;
  return {
    active: Boolean(q.active),
    reason: q.reason ? String(q.reason) : "",
    quarantinedAt: q.quarantinedAt ? String(q.quarantinedAt) : "",
    appealDeadline: q.appealDeadline ? String(q.appealDeadline) : null,
    source: q.source ? String(q.source) : "",
  };
}

/** Keep only well-formed `{hostPort, containerPort}` entries the agent assigned. */
function normalizePortMappings(raw: unknown): Instance["portMappings"] {
  const out: NonNullable<Instance["portMappings"]> = [];
  if (!Array.isArray(raw)) return out;
  for (const entry of raw) {
    const candidate = entry as { hostPort?: unknown; containerPort?: unknown };
    const hostPort = Number(candidate?.hostPort);
    const containerPort = Number(candidate?.containerPort);
    if (!Number.isFinite(hostPort) || hostPort < 1 || hostPort > 65535) continue;
    if (!Number.isFinite(containerPort) || containerPort < 1 || containerPort > 65535) continue;
    out.push({ hostPort, containerPort });
  }
  return out;
}

function normalizeRoutes(raw: unknown): SiteRoute[] {
  if (!Array.isArray(raw)) return [];
  const out: SiteRoute[] = [];
  for (const entry of raw) {
    const r = entry as Partial<SiteRoute>;
    const label = String(r.label ?? "").trim().toLowerCase();
    const originPort = Number(r.originPort);
    if (!label || !Number.isInteger(originPort) || originPort < 1) continue;
    out.push({
      label,
      originPort,
      hostname: String(r.hostname ?? ""),
      url: String(r.url ?? ""),
      sslipHostname: r.sslipHostname ? String(r.sslipHostname) : null,
      sslipUrl: r.sslipUrl ? String(r.sslipUrl) : null,
      customDomains: Array.isArray(r.customDomains)
        ? r.customDomains.map((d) => String(d)).filter(Boolean)
        : [],
    });
  }
  return out;
}

function isRunningStatus(status: string): boolean {
  const key = status.trim().toUpperCase();
  return key === "RUNNING" || key === "ACTIVE";
}

/** Ticking clock for live uptime display. */
function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [active]);
  return now;
}

export default function InstanceDetailPage() {
  return (
    <Suspense fallback={<div className="pt-8"><p className="text-sm text-text-muted">Loading instance…</p></div>}>
      <InstanceDetailInner />
    </Suspense>
  );
}

function InstanceDetailInner() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = (searchParams.get("tab") as Tab | null);
  const [instance, setInstance] = useState<Instance | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>(initialTab && TABS.some((t) => t.id === initialTab) ? initialTab : "Overview");
  const [confirm, setConfirm] = useState<"rebuild" | "delete" | "destroy" | null>(null);
  const [sshKeys, setSshKeys] = useState<{ id: string; name: string; fingerprint: string }[]>([]);
  const [rebuildAuthMethod, setRebuildAuthMethod] = useState<"keep" | "ssh-key" | "password">("keep");
  const [rebuildSshKeyId, setRebuildSshKeyId] = useState<string | null>(null);
  const [rebuildPassword, setRebuildPassword] = useState("");
  const [rebuildImage, setRebuildImage] = useState<string>("");
  const [rebuildAppEnv, setRebuildAppEnv] = useState<Record<string, string>>({});
  const [acting, setActing] = useState(false);

  /** Guards against an out-of-order response after switching instances. */
  const instanceSeq = useRef(0);

  /** Timestamp of the last successful instance fetch — basis for live uptime. */
  const lastFetchAt = useRef(0);

  /** Re-fetch the instance so status, uptime and published ports stay current. */
  const refreshInstance = useCallback(async () => {
    const seq = ++instanceSeq.current;
    try {
      const raw = (await api().get(`/v1/instances/${params.id}`)) as Record<string, unknown>;
      if (seq !== instanceSeq.current) return;
      lastFetchAt.current = Date.now();
      setInstance(raw ? normalizeInstance(raw) : null);
    } catch (err) {
      console.error("Failed to load instance", err);
    }
  }, [params.id]);

  useEffect(() => {
    const t = searchParams.get("tab") as Tab | null;
    if (t && TABS.some((x) => x.id === t)) setTab(t);
  }, [searchParams]);

  useEffect(() => {
    const load = async () => {
      const seq = ++instanceSeq.current;
      setLoading(true);
      try {
        const [inst, pl, keys] = await Promise.all([
          api().get(`/v1/instances/${params.id}`) as Promise<Record<string, unknown>>,
          api().get("/v1/plans") as Promise<Plan[]>,
          api().get("/v1/ssh-keys") as Promise<{ id: string; name: string; fingerprint: string }[]>,
        ]);
        if (seq !== instanceSeq.current) return;
        lastFetchAt.current = Date.now();
        setInstance(inst ? normalizeInstance(inst) : null);
        // Default the rebuild image to the instance's current image so the
        // rebuild dialog shows what will be reinstalled and doesn't silently
        // fall back to a different app (e.g. gitea) when the user doesn't
        // touch the selector.
        if (inst) setRebuildImage(String((inst as any).image ?? ""));
        setPlans(pl ?? []);
        setSshKeys(Array.isArray(keys) ? keys : []);
      } catch (err) {
        console.error("Failed to load instance", err);
        if (seq === instanceSeq.current) setInstance(null);
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [params.id]);

  /** Ensures we only attempt immediate payment verification once per page load. */
  const paymentVerifyAttempted = useRef(false);

  // When the instance is still CREATING, verify payment right away instead of
  // waiting for the Paystack webhook. The verify job enqueues provisioning on success.
  useEffect(() => {
    if (!instance || instance.status !== "CREATING" || paymentVerifyAttempted.current) return;
    const reference = sessionStorage.getItem("nc_checkout_reference");
    if (!reference) return;
    paymentVerifyAttempted.current = true;
    let cancelled = false;
    (async () => {
      try {
        await api().post("/v1/billing/checkout/verify", { reference });
      } catch {
        // Verification is retried by the queue job; the interval poll below
        // will pick up the status change once provisioning starts.
      }
      if (!cancelled) sessionStorage.removeItem("nc_checkout_reference");
    })();
    return () => {
      cancelled = true;
    };
  }, [instance, params.id]);

  /** Live lifecycle events from the control plane (SOURCE_OF_TRUTH §6). */
  const handleInstanceStatus = useCallback(
    (instanceId: string, status: string) => {
      if (instanceId !== params.id) return;
      setInstance((prev) => (prev ? { ...prev, status } : prev));
      void refreshInstance();
    },
    [params.id, refreshInstance],
  );
  const handleInstanceProgress = useCallback(
    (instanceId: string, _step: string) => {
      if (instanceId !== params.id) return;
      void refreshInstance();
    },
    [params.id, refreshInstance],
  );
  const realtimeState = useInstanceRealtime(handleInstanceStatus, handleInstanceProgress);

  // Keep usage + effective health fresh. Faster poll when the socket is down.
  useEffect(() => {
    const ms = realtimeState === "connected" ? 15_000 : 5_000;
    const timer = window.setInterval(() => void refreshInstance(), ms);
    return () => window.clearInterval(timer);
  }, [realtimeState, refreshInstance]);

  // Auto-refresh when the user returns to the tab so the instance view never looks stale.
  useRefreshOnFocus(() => void refreshInstance(), realtimeState === "disconnected");

  const plan = instance
    ? plans.find((p) => p.name === instance.plan || p.slug === instance.plan.toLowerCase() || p.name.toLowerCase() === instance.plan.toLowerCase())
    : undefined;

  /** Live clock for uptime ticking while the instance is running. */
  const now = useNow(isRunningStatus(instance?.status ?? ""));

  useEffect(() => {
    if (loading || instance) return;
    const t = setTimeout(() => router.push("/dashboard/instances"), 2500);
    return () => clearTimeout(t);
  }, [instance, loading, router]);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-72" />
        <div className="flex gap-2">
          <Skeleton className="h-9 w-24" />
          <Skeleton className="h-9 w-24" />
        </div>
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (!instance) {
    return (
      <div className="pt-8">
        <EmptyState
          title="Instance not found"
          body="That instance is gone or the link is wrong."
          action={
            <PrimaryButton onClick={() => router.push("/dashboard/instances")}>
              Back to instances
            </PrimaryButton>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {instance.quarantine?.active && (
        <div className="flex items-start gap-3 rounded-md border border-danger/40 bg-danger/10 p-4">
          <ShieldWarning size={20} weight="fill" className="mt-0.5 shrink-0 text-danger" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-danger">This instance has been quarantined</p>
            {instance.quarantine.reason ? (
              <p className="mt-1 text-sm text-text-secondary">
                <span className="text-text-muted">Reason: </span>
                {instance.quarantine.reason}
              </p>
            ) : null}
            <p className="mt-1 text-xs text-text-muted">
              {instance.quarantine.appealDeadline
                ? `You can appeal by ${new Date(instance.quarantine.appealDeadline).toLocaleDateString("en-NG", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}. Contact support to appeal.`
                : "Contact support to appeal."}
            </p>
          </div>
        </div>
      )}
      <div>
        <button
          type="button"
          onClick={() => router.push("/dashboard/instances")}
          className="mb-3 inline-flex items-center gap-1.5 text-sm text-text-muted transition-colors hover:text-text"
        >
          <ArrowLeft size={14} /> Back to Instances
        </button>

        <div className="flex min-w-0 flex-col gap-4 border-b border-border-subtle pb-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 flex-wrap items-center gap-3">
              <h1 className="min-w-0 max-w-full truncate font-mono text-[24px] font-medium tracking-tight text-text sm:text-[28px]" title={instance.hostname}>
                {instance.hostname}
              </h1>
              <StatusDot
                className="shrink-0"
                status={instance.status as "Running" | "Stopped" | "Error" | "Suspended" | "Creating" | "Paused" | "Degraded"}
              />
            </div>
            <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
              <span className="max-w-full truncate" title={instance.plan}>{instance.plan}</span>
              <span className="truncate">{instance.os}</span>
              <span className={realtimeState === "connected" ? "text-accent" : realtimeState === "reconnecting" ? "text-warninging" : "text-text-muted"}>
                {realtimeState === "connected" ? "Live updates on" : realtimeState === "reconnecting" ? "Reconnecting" : realtimeState === "connecting" ? "Connecting" : "Polling"}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {instance.status === "Paused" || (instance.status === "SUSPENDED" && !instance.quarantine?.active) ? (
              <PrimaryButton onClick={() => router.push("/dashboard/billing")}>
                Renew subscription
              </PrimaryButton>
            ) : !isRunningStatus(instance.status) ? (
              <PrimaryButton
                disabled={acting}
                onClick={async () => {
                  setActing(true);
                  try {
                    await api().post(`/v1/instances/${instance.id}/action`, { action: "START" });
                    toast.success(`${instance.hostname} starting`);
                  } catch (err) {
                    notifyError(err, `We couldn’t start ${instance.hostname}.`);
                  } finally {
                    setActing(false);
                  }
                }}
              >
                <Play size={14} weight="fill" /> {acting ? "Starting…" : "Start"}
              </PrimaryButton>
            ) : (
              <SecondaryButton
                disabled={acting}
                onClick={async () => {
                  setActing(true);
                  try {
                    await api().post(`/v1/instances/${instance.id}/action`, { action: "STOP" });
                    toast.success(`${instance.hostname} stopping`);
                  } catch (err) {
                    notifyError(err, `We couldn’t stop ${instance.hostname}.`);
                  } finally {
                    setActing(false);
                  }
                }}
              >
                <Stop size={14} weight="fill" /> {acting ? "Stopping…" : "Stop"}
              </SecondaryButton>
            )}
            {instance.status !== "Paused" && instance.status !== "SUSPENDED" && (
              <SecondaryButton onClick={() => {
                setRebuildImage(instance.installedApp?.slug || (instance as any).image || instance.os || "ubuntu-24.04");
                setConfirm("rebuild");
              }}>
                <ArrowClockwise size={14} /> Rebuild
              </SecondaryButton>
            )}
            <Link
              href={`/dashboard/usage?instance=${instance.id}`}
              className="text-xs text-accent hover:text-accent/90 underline underline-offset-4"
            >
              View usage
            </Link>
          </div>
        </div>
      </div>

      {(instance.status === "Paused" || instance.status === "SUSPENDED") && (
        <div className="rounded-md border border-warning/40 bg-warning/5 p-4 text-sm text-text">
          <strong className="text-warninging">Instance paused.</strong> Your prepaid cycle has ended. Renew the subscription to restore access and avoid data loss.
        </div>
      )}

      <div className="flex gap-1 overflow-x-auto border-b border-border-subtle" role="tablist" aria-label="Instance sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
              tab === t.id
                ? "border-accent text-text"
                : "border-transparent text-text-muted hover:border-border hover:text-text-secondary"
            }`}
          >
            <t.icon size={14} weight={tab === t.id ? "fill" : "regular"} className={tab === t.id ? "text-accent" : "text-text-muted"} />
            {t.id}
          </button>
        ))}
      </div>

      <div className="pb-8">
        {tab === "Overview" && (
          <OverviewTab
            instance={instance}
            plan={plan ?? null}
            now={now}
            lastFetchAt={lastFetchAt.current}
            onManageNetworking={() => setTab("Networking")}
            onActiveUsersSaved={(count, updatedAt) =>
              setInstance((prev) =>
                prev ? { ...prev, activeUsersCount: count, activeUsersUpdatedAt: updatedAt } : prev,
              )
            }
            onResourcesSaved={(alloc) =>
              setInstance((prev) =>
                prev
                  ? {
                      ...prev,
                      allocatedCpu: alloc.allocatedCpu,
                      allocatedRamMb: alloc.allocatedRamMb,
                      allocatedStorageGb: alloc.allocatedStorageGb,
                    }
                  : prev,
              )
            }
          />
        )}
        {tab === "Console" && <ConsoleTab id={instance.id} ip={instance.sshHost} hostname={instance.hostname} status={instance.status} />}
        {tab === "Metrics" && <MetricsTab id={instance.id} planName={instance.plan} plan={plan ?? null} />}
        {tab === "Networking" && <NetworkingTab instance={instance} onChanged={refreshInstance} />}
        {tab === "Backups" && <BackupsTab planName={instance.plan} />}
        {tab === "Settings" && (
          <SettingsTab
            instanceId={instance.id}
            hostname={instance.hostname}
            autoRenew={instance.autoRenew}
            plan={plan ?? null}
            installedApp={instance.installedApp ?? null}
            appUrl={instance.appUrl ?? null}
            websiteUrl={instance.websiteUrl}
            onAutoRenewChange={(v) => setInstance((prev) => (prev ? { ...prev, autoRenew: v } : prev))}
            onChanged={() => void refreshInstance()}
            onRequestRebuild={() => setConfirm("rebuild")}
            onRequestDestroy={() => setConfirm("destroy")}
          />
        )}
      </div>

      <ConfirmDialog
        open={confirm === "rebuild"}
        title={`Rebuild ${instance.hostname}?`}
        body={
          <div className="space-y-3">
            <p className="text-sm text-text">
              The operating system is reinstalled from the image and all data on the disk is destroyed. This action is irreversible.
            </p>
              <div className="space-y-2">
                <p className="text-xs font-medium text-text-secondary">Image / app</p>
                  <select
                    value={rebuildImage}
                    onChange={(e) => {
                      const val = e.target.value;
                      setRebuildImage(val);
                      const app = platformBySlug(val);
                      if (app?.envVars?.length) {
                        const next: Record<string, string> = {};
                        for (const ev of app.envVars) {
                          next[ev.key] = rebuildAppEnv[ev.key] ?? "";
                        }
                        setRebuildAppEnv(next);
                      } else {
                        setRebuildAppEnv({});
                      }
                    }}
                    className="w-full rounded-sm border border-border bg-bg px-3 py-2 text-sm text-text focus:border-accent focus:outline-none"
                  >
                  <optgroup label="Operating systems">
                    <option value="ubuntu-22.04">Ubuntu 22.04</option>
                    <option value="ubuntu-24.04">Ubuntu 24.04</option>
                    <option value="debian-12">Debian 12</option>
                    <option value="almalinux-9">AlmaLinux 9</option>
                  </optgroup>
                  {/* optgroup label="Marketplace apps" disabled */}
                  {/* <optgroup label="Marketplace apps">
                    {PLATFORMS.map((p) => (
                      <option key={p.slug} value={p.slug}>
                        {p.name}
                      </option>
                    ))}
                  </optgroup> */}
                </select>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-medium text-text-secondary">Authentication method</p>
                <div className="flex flex-col gap-1.5">
                  <label
                    className={`cursor-pointer rounded-sm border p-3 text-sm transition-colors ${
                      rebuildAuthMethod === "keep"
                        ? "border-accent bg-accent/10"
                        : "border-border-hover hover:border-border"
                    }`}
                    onClick={() => setRebuildAuthMethod("keep")}
                  >
                    <input
                      type="radio"
                      name="rebuildAuth"
                      checked={rebuildAuthMethod === "keep"}
                      onChange={() => setRebuildAuthMethod("keep")}
                      className="sr-only peer"
                    />
                    <div className="flex items-center gap-2">
                      <span className="font-medium">Keep current</span>
                      <span className="font-mono text-xs text-text-muted">
                        {instance.authMethod === "password" ? "root password" : `SSH key (${instance.sshKeyId ?? "—"})`}
                      </span>
                    </div>
                  </label>
                  <label
                    className={`cursor-pointer rounded-sm border p-3 text-sm transition-colors ${
                      rebuildAuthMethod === "ssh-key"
                        ? "border-accent bg-accent/10"
                        : "border-border-hover hover:border-border"
                    }`}
                    onClick={() => setRebuildAuthMethod("ssh-key")}
                  >
                    <input
                      type="radio"
                      name="rebuildAuth"
                      checked={rebuildAuthMethod === "ssh-key"}
                      onChange={() => setRebuildAuthMethod("ssh-key")}
                      className="sr-only peer"
                    />
                    <span className="font-medium">Switch to SSH key</span>
                  </label>
                  <label
                    className={`cursor-pointer rounded-sm border p-3 text-sm transition-colors ${
                      rebuildAuthMethod === "password"
                        ? "border-accent bg-accent/10"
                        : "border-border-hover hover:border-border"
                    }`}
                    onClick={() => setRebuildAuthMethod("password")}
                  >
                    <input
                      type="radio"
                      name="rebuildAuth"
                      checked={rebuildAuthMethod === "password"}
                      onChange={() => setRebuildAuthMethod("password")}
                      className="sr-only peer"
                    />
                    <span className="font-medium">Switch to root password</span>
                  </label>
                </div>
                {rebuildAuthMethod === "ssh-key" && sshKeys.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-text-secondary">SSH key</p>
                    <select
                      value={rebuildSshKeyId ?? ""}
                      onChange={(e) => setRebuildSshKeyId(e.target.value || null)}
                      className="w-full rounded-sm border border-border bg-bg px-3 py-2 text-sm text-text focus:border-accent focus:outline-none"
                    >
                      <option value="">Select an SSH key</option>
                      {sshKeys.map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {rebuildAuthMethod === "password" && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-text-secondary">New root password</p>
                    <input
                      type="password"
                      placeholder="Enter root password (min 8 chars, needs a letter, number and symbol)"
                      value={rebuildPassword}
                      onChange={(e) => setRebuildPassword(e.target.value)}
                      autoComplete="new-password"
                      className="w-full rounded-sm border border-border bg-bg px-3 py-2 text-sm text-text focus:border-accent focus:outline-none"
                    />
                    <p className="text-xs text-text-muted">
                      Leave empty to auto-generate one.
                    </p>
                  </div>
                )}
                {isMarketplaceAppImage(rebuildImage) && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-text-secondary">App secrets &amp; keys</p>
                    <p className="text-[10px] text-text-muted">
                      Provide the secrets {platformBySlug(rebuildImage)?.name} needs.
                    </p>
                    {platformBySlug(rebuildImage)?.envVars?.map((ev) => (
                      <label key={ev.key} className="block">
                        <span className="mb-1 flex items-center gap-2 text-[11px] font-medium text-text-muted">
                          <span className="font-mono text-text-secondary">{ev.key}</span>
                          {ev.required ? (
                            <span className="rounded bg-danger/15 px-1.5 py-0.5 text-[9px] text-danger">Required</span>
                          ) : (
                            <span className="rounded bg-surface px-1.5 py-0.5 text-[9px] text-text-muted">Optional</span>
                          )}
                        </span>
                        <input
                          type="password"
                          autoComplete="off"
                          spellCheck={false}
                          value={rebuildAppEnv[ev.key] ?? ""}
                          onChange={(e) =>
                            setRebuildAppEnv((s) => ({ ...s, [ev.key]: e.target.value }))
                          }
                          placeholder={ev.placeholder ?? "••••••••"}
                          className="w-full rounded-sm border border-border bg-bg px-3 py-2 font-mono text-sm text-text focus:border-accent focus:outline-none"
                        />
                        {ev.hint ? <span className="mt-1 block text-[11px] text-text-muted">{ev.hint}</span> : null}
                        {ev.required && !(rebuildAppEnv[ev.key] ?? "").trim() ? (
                          <span className="mt-1 block text-[11px] text-warning">Required before rebuild.</span>
                        ) : null}
                      </label>
                    ))}
                  </div>
                )}
              </div>
          </div>
        }
        confirmLabel="Rebuild instance"
        onClose={() => {
          setConfirm(null);
          setRebuildAuthMethod("keep");
          setRebuildSshKeyId(null);
          setRebuildPassword("");
          setRebuildAppEnv({});
          setRebuildImage(instance.installedApp?.slug || (instance as any).image || instance.os || "ubuntu-24.04");
        }}
        onConfirm={async () => {
          try {
            const body: Record<string, unknown> = { action: "REBUILD", image: rebuildImage || instance.os || "ubuntu-24.04" };
            if (rebuildAuthMethod === "ssh-key") {
              body.authMethod = "ssh-key";
              if (rebuildSshKeyId) body.sshKeyId = rebuildSshKeyId;
            } else if (rebuildAuthMethod === "password") {
              body.authMethod = "password";
              if (rebuildPassword.trim()) body.rootPassword = rebuildPassword.trim();
            }
            if (isMarketplaceAppImage(rebuildImage)) {
              body.env = rebuildAppEnv;
            }
            // "keep" sends no auth overrides → backend preserves current method
            await api().post(`/v1/instances/${instance.id}/action`, body);
            toast.success(`${instance.hostname} rebuild started`);
          } catch (err) {
            notifyError(err, `We couldn’t rebuild ${instance.hostname}.`);
          }
          setConfirm(null);
        }}
      />
      <ConfirmDialog
        open={confirm === "destroy"}
        title={`Destroy ${instance.hostname}?`}
        body="The instance and all of its data will be permanently erased from the server and cannot be recovered. Type the hostname to confirm."
        confirmLabel="Destroy instance"
        requireText={instance.hostname}
        onClose={() => setConfirm(null)}
        onConfirm={async () => { try { await api().del(`/v1/instances/${instance.id}`); toast.success(`${instance.hostname} destroyed`); router.push("/dashboard/instances"); } catch (err) { notifyError(err, `We couldn’t destroy ${instance.hostname}.`); setConfirm(null); } }}
      />
    </div>
  );
}

/** Ports customers can actually connect to: the SSH mapping plus any service
 *  ports the instance publishes. Rendered from the latest instance payload. */
function PublishedPorts({
  instance,
  onManage,
}: {
  instance: Instance;
  onManage?: () => void;
}) {
  const servicePorts = (instance.portMappings ?? []).filter((m) => m.containerPort !== 22);
  return (
    <div className="min-w-0 flex-1 sm:col-span-2">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="text-xs font-medium text-text-muted">Published ports</div>
        {onManage ? (
          <button
            type="button"
            onClick={onManage}
            className="text-xs text-accent hover:text-accent/90"
          >
            Manage in Networking
          </button>
        ) : null}
      </div>
      {servicePorts.length === 0 ? (
        <p className="text-sm text-text-muted">
          Only SSH is published. Websites use the HTTPS URL above; use Networking to publish raw TCP
          ports for databases, games, or MQTT.
        </p>
      ) : (
        <ul className="overflow-hidden rounded-md border border-border-faint">
          {servicePorts.map((m) => {
            const url = instance.sshHost ? `tcp://${instance.sshHost}:${m.hostPort}` : String(m.hostPort);
            return (
              <li
                key={`${m.hostPort}:${m.containerPort}`}
                className="flex min-w-0 items-center justify-between gap-3 border-b border-border-faint px-3 py-2 font-mono text-xs last:border-b-0"
              >
                <span className="min-w-0 truncate text-text" title={url}>
                  {url}
                </span>
                <span className="shrink-0 text-text-muted">→ :{m.containerPort}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function OverviewTab({
  instance,
  plan,
  now,
  lastFetchAt,
  onManageNetworking,
  onActiveUsersSaved,
  onResourcesSaved,
}: {
  instance: Instance;
  plan: Plan | null;
  now: number;
  lastFetchAt: number;
  onManageNetworking?: () => void;
  onActiveUsersSaved?: (count: number, updatedAt: string) => void;
  onResourcesSaved?: (alloc: {
    allocatedCpu: number;
    allocatedRamMb: number;
    allocatedStorageGb: number;
  }) => void;
}) {
  const uptime = isRunningStatus(instance.status)
    ? formatUptime((instance.uptimeSeconds ?? 0) + Math.floor((now - lastFetchAt) / 1000))
    : null;
  const [mau, setMau] = useState(String(instance.activeUsersCount ?? 0));
  const [savingMau, setSavingMau] = useState(false);
  const planCpu = plan?.cpu ?? 1;
  const planRamMb = plan?.ramMb ?? 1024;
  const planStorageGb = plan?.storageGb ?? 20;
  const [rankCpu, setRankCpu] = useState(String(instance.allocatedCpu ?? planCpu));
  const [rankRamMb, setRankRamMb] = useState(String(instance.allocatedRamMb ?? planRamMb));
  const [rankStorageGb, setRankStorageGb] = useState(String(instance.allocatedStorageGb ?? planStorageGb));
  const [savingRank, setSavingRank] = useState(false);
  const [rankEstimate, setRankEstimate] = useState<number | null>(null);

  useEffect(() => {
    setMau(String(instance.activeUsersCount ?? 0));
  }, [instance.activeUsersCount]);

  useEffect(() => {
    setRankCpu(String(instance.allocatedCpu ?? planCpu));
    setRankRamMb(String(instance.allocatedRamMb ?? planRamMb));
    setRankStorageGb(String(instance.allocatedStorageGb ?? planStorageGb));
  }, [instance.allocatedCpu, instance.allocatedRamMb, instance.allocatedStorageGb, planCpu, planRamMb, planStorageGb]);

  const saveMau = async () => {
    const n = Number(mau);
    if (!Number.isFinite(n) || n < 0) {
      toast.error("Enter a non-negative active user count");
      return;
    }
    setSavingMau(true);
    try {
      const res = (await api().post(`/v1/instances/${instance.id}/active-users`, {
        activeUsers: Math.floor(n),
      })) as { activeUsersCount: number; activeUsersUpdatedAt: string };
      toast.success("Active users saved for next renewal");
      onActiveUsersSaved?.(res.activeUsersCount, res.activeUsersUpdatedAt);
    } catch (err) {
      notifyError(err, "We couldn’t save your active user count.");
    } finally {
      setSavingMau(false);
    }
  };

  const saveRankUp = async () => {
    const cpu = Number(rankCpu);
    const ramMb = Number(rankRamMb);
    const storageGb = Number(rankStorageGb);
    if (![cpu, ramMb, storageGb].every((n) => Number.isFinite(n) && n > 0)) {
      toast.error("Enter valid CPU, RAM, and storage");
      return;
    }
    setSavingRank(true);
    try {
      const res = (await api().post(`/v1/instances/${instance.id}/resources`, {
        cpu,
        ramMb,
        storageGb,
      })) as {
        allocatedCpu: number;
        allocatedRamMb: number;
        allocatedStorageGb: number;
        estimate?: { totalNgn: number };
      };
      toast.success("Resource rank-up saved for next renewal");
      setRankEstimate(res.estimate?.totalNgn ?? null);
      onResourcesSaved?.({
        allocatedCpu: res.allocatedCpu,
        allocatedRamMb: res.allocatedRamMb,
        allocatedStorageGb: res.allocatedStorageGb,
      });
    } catch (err) {
      notifyError(err, "We couldn’t save your resource change.");
    } finally {
      setSavingRank(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <section>
          <h2 className="mb-3 text-xs font-medium text-text-muted">Connection</h2>
          {!isRunningStatus(instance.status) && (
            <div className="flex-1 sm:col-span-2 rounded-md border border-warning/40 bg-warning/5 p-3">
              <p className="text-sm text-text">
                Instance is <strong className="text-warninging">{instance.status}</strong>. Start it before SSH will work.
              </p>
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {isMarketplaceAppImage(instance.installedApp?.slug ?? undefined) ? (
              <div className="flex-1 sm:col-span-2 rounded-md border border-info/40 bg-info/5 p-3">
                <p className="text-sm text-text">
                  This instance runs{" "}
                  <strong className="text-info">{instance.installedApp?.slug}</strong> and does not allow direct SSH
                  access. Rebuild it back to an empty OS image to enable SSH.
                </p>
              </div>
            ) : (
              <>
                <div className="sm:col-span-2">
                  <p className="mb-1.5 text-xs font-medium text-text-secondary">SSH command</p>
                  <CopyField
                    value={sshCommand(instance.sshHost, instance.sshPort, instance.hostname) ?? "—"}
                    label="SSH command"
                  />
                  <p className="mt-1.5 text-[11px] text-text-muted">
                    Use this as-is. The host key alias keeps known_hosts entries separate when several servers share a node.
                  </p>
                </div>
                {instance.authMethod === "password" && instance.rootPassword ? (
                  <div className="sm:col-span-2">
                    <p className="mb-1.5 text-xs font-medium text-text-secondary">Root password</p>
                    <CopyField value={instance.rootPassword} label="Root password" />
                    <p className="mt-1.5 text-[11px] text-text-muted">
                      Change this after your first login if anyone else has seen it.
                    </p>
                  </div>
                ) : null}
                <div className="flex-1"><CopyField value={instance.sshHost || "—"} label="Address" /></div>
                <div className="flex-1"><CopyField value={instance.sshPort ? String(instance.sshPort) : "22"} label="SSH port" /></div>
                {instance.ipv6 ? (
                  <div className="flex-1 sm:col-span-2"><CopyField value={instance.ipv6} label="IPv6 address" /></div>
                ) : null}
                <details className="sm:col-span-2 rounded-md border border-border-subtle bg-card">
                  <summary className="cursor-pointer px-3 py-2.5 text-xs font-medium text-text-secondary">More connection options</summary>
                  <div className="space-y-3 border-t border-border-faint p-3">
                    <div>
                      <p className="mb-1.5 text-[11px] font-medium text-text-muted">Install your public key</p>
                      <CopyField
                        value={sshCopyIdCommand(instance.sshHost, instance.sshPort, instance.hostname) ?? "—"}
                        label="Install your public key"
                      />
                    </div>
                    <div>
                      <p className="mb-1.5 text-[11px] font-medium text-text-muted">Save an SSH alias on your laptop</p>
                      <CopyField
                        value={sshConfigInstallCommand(instance.sshHost, instance.sshPort, instance.hostname) ?? "—"}
                        label="Save SSH alias"
                      />
                      <p className="mt-1.5 text-[11px] text-text-muted">
                        Run this once, then connect with{" "}
                        <span className="font-mono">ssh nc-{instance.hostname || "…"}</span>.
                      </p>
                    </div>
                    <div>
                      <p className="mb-1.5 text-[11px] font-medium text-text-muted">Use the alias</p>
                      <CopyField
                        value={sshAliasCommand(instance.hostname) ?? "—"}
                        label="Use the SSH alias"
                      />
                    </div>
                  </div>
                </details>
              </>
            )}
            <div className="flex-1 sm:col-span-2">
              <CopyField
                value={instance.websiteUrl || platformWebsiteUrl(instance) || "—"}
                label="Cluster main site (HTTPS)"
              />
            </div>
            {instance.appUrl ? (
              <div className="flex-1 sm:col-span-2">
                <CopyField
                  value={instance.appUrl}
                  label={`App ${instance.installedApp?.name || instance.installedApp?.slug || ""} (${instance.installedApp?.installId || "id"})`}
                />
              </div>
            ) : null}
            <PublishedPorts
              instance={instance}
              {...(onManageNetworking ? { onManage: onManageNetworking } : {})}
            />
          </div>
        </section>

        <section>
          <h2 className="mb-3 text-xs font-medium text-text-muted">Configuration</h2>
          <DashCard padding={false} className="overflow-hidden">
            <dl className="divide-y divide-border-faint">
              <SpecRow k="Plan" v={instance.plan || "—"} mono />
              <SpecRow k="OS Image" v={instance.os || "—"} mono />
              <SpecRow k="Compute" v={plan ? `${plan.cpu} vCPU, ${plan.ramMb / 1024}GB RAM` : "—"} mono />
              <SpecRow k="Storage" v={plan ? `${plan.storageGb}GB NVMe SSD` : "—"} mono />
            </dl>
          </DashCard>
        </section>

        <section>
          <h2 className="mb-3 text-xs font-medium text-text-muted">Lifecycle</h2>
          <DashCard padding={false} className="overflow-hidden">
            <dl className="divide-y divide-border-faint">
              <SpecRow k="Status" v={instance.status} />
              <SpecRow k="Created" v={instance.createdAt ? new Date(instance.createdAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" }) : "—"} />
              <SpecRow k="Uptime" v={uptime ?? "—"} mono />
            </dl>
          </DashCard>
        </section>

        <section>
          <h2 className="mb-3 text-xs font-medium text-text-muted">Pay as you use</h2>
          <DashCard className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="min-w-0 space-y-1.5">
                <span className="text-xs font-medium text-text-muted">vCPU</span>
                <input
                  type="number"
                  min={planCpu}
                  step={0.5}
                  value={rankCpu}
                  onChange={(e) => setRankCpu(e.target.value)}
                  className="w-full rounded-md border border-border bg-surface px-3 py-2 font-mono text-sm text-text outline-none focus:border-accent"
                />
              </label>
              <label className="min-w-0 space-y-1.5">
                <span className="text-xs font-medium text-text-muted">RAM (MB)</span>
                <input
                  type="number"
                  min={planRamMb}
                  step={256}
                  value={rankRamMb}
                  onChange={(e) => setRankRamMb(e.target.value)}
                  className="w-full rounded-md border border-border bg-surface px-3 py-2 font-mono text-sm text-text outline-none focus:border-accent"
                />
              </label>
              <label className="min-w-0 space-y-1.5">
                <span className="text-xs font-medium text-text-muted">Storage (GB)</span>
                <input
                  type="number"
                  min={planStorageGb}
                  step={5}
                  value={rankStorageGb}
                  onChange={(e) => setRankStorageGb(e.target.value)}
                  className="w-full rounded-md border border-border bg-surface px-3 py-2 font-mono text-sm text-text outline-none focus:border-accent"
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <PrimaryButton type="button" disabled={savingRank} onClick={() => void saveRankUp()}>
                {savingRank ? "Saving…" : "Save rank-up"}
              </PrimaryButton>
              {rankEstimate != null ? (
                <p className="text-xs text-text-muted">
                  Estimated monthly with this size: <span className="font-mono text-text">₦{Math.round(rankEstimate).toLocaleString("en-NG")}</span>
                </p>
              ) : null}
            </div>
          </DashCard>
        </section>
      </div>
    </div>
  );
}

function SpecRow({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 px-4 py-3 transition-colors hover:bg-surface-hover/40 sm:flex-row sm:items-center sm:gap-4">
      <dt className="w-40 shrink-0 text-sm text-text-muted">{k}</dt>
      <dd className={`min-w-0 break-all text-sm text-text ${mono ? "font-mono text-xs" : ""}`}>{v}</dd>
    </div>
  );
}

function hoursSince(iso: string): string {
  const h = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000));
  if (h < 1) return "<1h";
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

function formatUptime(seconds?: number | null): string | null {
  if (seconds == null || seconds < 0) return null;
  const h = Math.floor(seconds / 3600);
  if (h < 1) return "<1h";
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

function ConsoleTab({ id, ip, hostname, status }: { id: string; ip: string; hostname: string; status: string }) {
  const [tokenInfo, setTokenInfo] = useState<{ token: string; expiresIn: number; namespace: string } | null>(null);
  const [connectStatus, setConnectStatus] = useState<"idle" | "fetching" | "ready" | "subscribed" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isRunningStatus(status)) {
      setConnectStatus("error");
      setErrorMsg("Console is only available when the instance is running.");
      return;
    }

    let socket: Socket | null = null;
    let cancelled = false;

    /** Mint a fresh subscribe token; the SPA session rotates over HTTP if needed. */
    const fetchToken = async () => {
      const data = (await api().get(`/v1/instances/${id}/console-token`)) as {
        token: string;
        expiresIn: number;
        namespace: string;
      };
      if (!cancelled) setTokenInfo(data);
      return data;
    };

    const run = async () => {
      setConnectStatus("fetching");
      setErrorMsg(null);
      try {
        const data = await fetchToken();
        if (cancelled) return;
        setConnectStatus("ready");

        const wsBase = process.env.NEXT_PUBLIC_WS_URL;
        if (wsBase) {
          const namespace = data.namespace || "/ws";
          socket = io(`${wsBase}${namespace}`, { withCredentials: true, transports: ["websocket", "polling"] });
          socket.on("connect", () => {
            // Always subscribe with a token minted at connect time. The token is
            // short-lived by design, so replaying the one fetched on mount made
            // every reconnect (network blip, laptop sleep, gateway restart) fail
            // with "Console token expired" and left the console dead.
            void fetchToken()
              .then((fresh) => {
                socket?.emit("console.subscribe", { instanceId: id, token: fresh.token });
              })
              .catch(() => {
                setConnectStatus("error");
                setErrorMsg("Could not renew the console token");
              });
          });
          socket.on("instance.provisioning.progress", (payload: { instanceId?: string; step?: string }) => {
            if (payload?.instanceId === id && payload.step === "console-attached") {
              setConnectStatus("subscribed");
            }
          });
          socket.on("error", (err: { code?: string; message?: string }) => {
            // Expired subscribe token: mint a new one and resubscribe silently.
            if (err?.code === "CONSOLE_TOKEN_INVALID") {
              void fetchToken()
                .then((fresh) => {
                  socket?.emit("console.subscribe", { instanceId: id, token: fresh.token });
                })
                .catch(() => {
                  setConnectStatus("error");
                  setErrorMsg("Could not renew the console token");
                });
              return;
            }
            setConnectStatus("error");
            setErrorMsg(err?.message ?? "Console connection failed");
          });
          socket.on("connect_error", () => {
            setConnectStatus("ready");
            setErrorMsg("Realtime link unavailable — retrying automatically; SSH is unaffected.");
          });
        }
      } catch (err) {
        if (cancelled) return;
        setConnectStatus("error");
        setErrorMsg(err instanceof Error ? err.message : "Failed to fetch console token");
      }
    };

    void run();
    return () => {
      cancelled = true;
      socket?.disconnect();
    };
  }, [id, status]);

  return (
    <div className="max-w-4xl space-y-4">
      <DashCard className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-md border border-border-subtle bg-surface text-accent">
            <TerminalWindow size={18} weight="fill" />
          </div>
          <div>
            <h2 className="text-sm font-medium text-text">Console session</h2>
            <p className="font-mono text-xs text-text-muted">{hostname}{ip ? ` · ${ip}` : ""}</p>
          </div>
        </div>

        {connectStatus === "fetching" && <p className="text-sm text-text-muted">Requesting console token…</p>}
        {connectStatus === "ready" && (
          <p className="text-sm font-medium text-success">Console session ready ({tokenInfo?.expiresIn ?? 60}s)</p>
        )}
        {connectStatus === "subscribed" && (
          <p className="text-sm font-medium text-success">Connected — console channel attached</p>
        )}
        {errorMsg && <p className="text-sm text-danger">{errorMsg}</p>}

        {tokenInfo && (
          <div className="overflow-hidden rounded-md border border-border-faint">
            <dl className="divide-y divide-border-faint">
              <SpecRow k="Hostname" v={hostname} mono />
              <SpecRow k="IP" v={ip || "—"} mono />
              <SpecRow k="Namespace" v={tokenInfo.namespace} mono />
              <SpecRow k="Token TTL" v={`${tokenInfo.expiresIn}s`} mono />
            </dl>
          </div>
        )}

        <p className="text-xs leading-relaxed text-text-muted">
          Use SSH for a full interactive shell: <span className="font-mono text-text-secondary">{ip ? `ssh root@${ip}` : "ssh root@&lt;ip&gt;"}</span>.
          To install your public key for passwordless access, run <span className="font-mono text-text-secondary">{ip ? `ssh-copy-id -i ~/.ssh/id_ed25519.pub root@${ip}` : "ssh-copy-id -i ~/.ssh/id_ed25519.pub root@&lt;ip&gt;"}</span> from your local machine.
          The browser console attaches via a short-lived token that is renewed automatically on every
          reconnect — no need to refresh the tab.
        </p>
      </DashCard>
    </div>
  );
}

type Range = "1h" | "24h" | "7d";

/** Keep Recharts snappy when the agent has pushed hundreds of 15s samples. */
function downsamplePoints(points: MetricPoint[], max = 80): MetricPoint[] {
  if (points.length <= max) return points;
  const out: MetricPoint[] = [];
  const step = (points.length - 1) / (max - 1);
  for (let i = 0; i < max; i++) {
    out.push(points[Math.round(i * step)]!);
  }
  return out;
}

function formatMetricTick(iso: string, range: Range): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  if (range === "7d") {
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }
  return d.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function MetricsTab({ id, planName, plan }: { id: string; planName: string; plan: Plan | null }) {
  const [range, setRange] = useState<Range>("24h");
  const [points, setPoints] = useState<MetricPoint[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const load = async (quiet: boolean) => {
      if (!quiet) setLoading(true);
      try {
        const data = await api().get(`/v1/instances/${id}/metrics?range=${range}`) as { range: string; points: MetricPoint[] };
        if (!cancelled) {
          setPoints(Array.isArray(data.points) ? data.points : []);
          if (!quiet) setLoading(false);
        }
      } catch (err) {
        if (!cancelled && !quiet) {
          setPoints([]);
          notifyError(err, "We couldn’t load metrics for this instance.");
          setLoading(false);
        }
      } finally {
        if (!cancelled && quiet) setLoading(false);
      }
    };
    void load(false);
    // The agent pushes a fresh sample every 15s; poll so the charts stay live
    // without waiting for the user to change the selected range.
    const pollMs = 15_000;
    const timer = window.setInterval(() => void load(true), pollMs);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [id, range]);

  const sampled = useMemo(() => downsamplePoints(points), [points]);

  const series = useMemo(() => {
    const toChart = (sel: (p: MetricPoint) => number): ChartPoint[] =>
      sampled.map((p) => ({
        label: formatMetricTick(p.timestamp, range),
        value: Math.round(sel(p) * 1000) / 1000,
        periodStart: p.timestamp,
      }));
    return {
      cpu: toChart((p) => p.cpuPct),
      ram: toChart((p) => p.ramMb),
      disk: toChart((p) => p.diskGb),
      net: toChart((p) => p.networkMb),
    };
  }, [sampled, range]);

  const cpuVals = series.cpu.map((p) => p.value);
  const ramVals = series.ram.map((p) => p.value);
  const diskVals = series.disk.map((p) => p.value);
  const netVals = series.net.map((p) => p.value);

  return (
    <div className="max-w-4xl space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-medium text-text">Live metrics</h2>
          <p className="mt-1 text-sm text-text-muted">
            Resource usage on your {planName || "instance"} plan
            {plan ? ` (${plan.cpu}c / ${plan.ramMb / 1024}g)` : ""}. Updates automatically every 15 seconds.
          </p>
        </div>
        <SegmentedControl
          size="sm"
          value={range}
          onChange={setRange}
          options={[
            { value: "1h", label: "1H" },
            { value: "24h", label: "24H" },
            { value: "7d", label: "7D" },
          ]}
        />
      </div>

      {loading ? (
        <p className="text-sm text-text-muted">Loading metrics…</p>
      ) : points.length === 0 ? (
        <DashCard className="py-10 text-center">
          <p className="text-sm font-medium text-text">No metrics yet</p>
          <p className="mt-2 text-sm text-text-muted">Samples appear once our server starts reporting usage for this range.</p>
        </DashCard>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <MetricChartCard
            label="CPU Utilization"
            peakLabel={`${Math.round(peak(cpuVals))}%`}
            color="var(--accent)"
            data={series.cpu}
            valueFormatter={(v) => `${v}%`}
          />
          <MetricChartCard
            label="Memory Usage"
            peakLabel={`${formatPeak(peak(ramVals), "MB")}`}
            color="var(--info)"
            data={series.ram}
            valueFormatter={(v) => formatPeak(v, "MB")}
          />
          <MetricChartCard
            label="Disk Usage"
            peakLabel={`${formatPeak(peak(diskVals), "GB")}`}
            color="var(--warning)"
            data={series.disk}
            valueFormatter={(v) => formatPeak(v, "GB")}
          />
          <MetricChartCard
            label="Network Traffic"
            peakLabel={`${formatPeak(peak(netVals), "MB")}`}
            color="var(--text)"
            data={series.net}
            valueFormatter={(v) => formatPeak(v, "MB")}
          />
        </div>
      )}
      <p className="font-mono text-[10px] text-text-muted">Resource usage · range {range}</p>
    </div>
  );
}

function peak(points: number[]): number {
  return points.reduce((a, b) => Math.max(a, b), 0);
}

function formatPeak(value: number, unit: "MB" | "GB"): string {
  if (unit === "MB" && value >= 1024) return `${(value / 1024).toFixed(1)} GB`;
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${unit}`;
}

const MetricChartCardInner = ({
  label,
  peakLabel,
  color,
  data,
  valueFormatter,
}: {
  label: string;
  peakLabel: string;
  color: string;
  data: ChartPoint[];
  valueFormatter: (v: number) => string;
}) => (
    <DashCard padding={false} className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-border-faint px-4 py-3">
        <span className="text-sm font-medium text-text">{label}</span>
        <span className="font-mono text-xs text-text-muted">Peak: {peakLabel}</span>
      </div>
      <div className="bg-bg/40 px-2 pb-2 pt-3">
        <SmoothBarChart data={data} height={120} color={color} valueFormatter={valueFormatter} showAxes />
      </div>
    </DashCard>
  );

const MetricChartCard = memo(MetricChartCardInner);

function platformWebsiteUrl(instance: Instance): string | null {
  const web = instance.routes?.find((r) => r.label === "web") ?? instance.routes?.[0];
  if (web?.url) return web.url;
  if (instance.websiteUrl) return instance.websiteUrl;
  if (web?.sslipUrl) return web.sslipUrl;
  const host = instance.hostname?.trim();
  if (!host) return null;
  return `https://${host}.nairacloud.xyz`;
}

function NetworkingTab({
  instance,
  onChanged,
}: {
  instance: Instance;
  onChanged: () => Promise<void> | void;
}) {
  const servicePorts = (instance.portMappings ?? []).filter((m) => m.containerPort !== 22);
  const routes =
    instance.routes && instance.routes.length > 0
      ? instance.routes
      : [
          {
            label: "web",
            originPort: instance.webOriginPort || 80,
            hostname: "",
            url: platformWebsiteUrl(instance) ?? "",
            customDomains: instance.customDomains ?? [],
          },
        ];
  const [containerPort, setContainerPort] = useState("8080");
  const [domain, setDomain] = useState("");
  const [domainRoute, setDomainRoute] = useState(routes[0]?.label ?? "web");
  const [newLabel, setNewLabel] = useState("");
  const [newOrigin, setNewOrigin] = useState("3000");
  const [originDrafts, setOriginDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const running = isRunningStatus(instance.status);
  const atCap = (instance.portMappings?.length ?? 1) >= 10;
  const atSiteCap = routes.length >= 10;

  useEffect(() => {
    setOriginDrafts((prev) => {
      const next = { ...prev };
      for (const r of routes) {
        if (next[r.label] === undefined) next[r.label] = String(r.originPort);
      }
      return next;
    });
    if (!routes.some((r) => r.label === domainRoute)) {
      setDomainRoute(routes[0]?.label ?? "web");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sync when route set changes
  }, [instance.routes, instance.webOriginPort, instance.customDomains]);

  async function publish() {
    const port = Number(containerPort);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      toast.error("Enter a container port between 1 and 65535");
      return;
    }
    setBusy(true);
    try {
      const res = (await api().post(`/v1/instances/${instance.id}/ports`, {
        containerPort: port,
        protocol: "tcp",
      })) as { hostPort?: number; publicUrl?: string };
      toast.success(
        res.publicUrl
          ? `Published — open ${res.publicUrl}`
          : `Published on host port ${res.hostPort ?? "?"}`,
      );
      await onChanged();
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message?: string }).message)
          : "Failed to publish port";
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  async function saveOrigin(label: string) {
    const port = Number(originDrafts[label] ?? "");
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      toast.error("Origin port must be 1–65535");
      return;
    }
    setBusy(true);
    try {
      await api().patch(`/v1/instances/${instance.id}/routes/${encodeURIComponent(label)}`, {
        originPort: port,
      });
      toast.success(`${label} origin set to :${port}`);
      await onChanged();
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message?: string }).message)
          : "Failed to set origin port";
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  async function addSite() {
    const label = newLabel.trim().toLowerCase();
    const originPort = Number(newOrigin);
    if (!label) {
      toast.error("Enter a site label like api or docs");
      return;
    }
    if (!Number.isInteger(originPort) || originPort < 1 || originPort > 65535) {
      toast.error("Origin port must be 1–65535");
      return;
    }
    setBusy(true);
    try {
      await api().post(`/v1/instances/${instance.id}/routes`, { label, originPort });
      toast.success(`Site ${label} added`);
      setNewLabel("");
      setNewOrigin("3000");
      await onChanged();
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message?: string }).message)
          : "Failed to add site";
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  async function removeSite(label: string) {
    setBusy(true);
    try {
      await api().del(`/v1/instances/${instance.id}/routes/${encodeURIComponent(label)}`);
      toast.success(`Removed site ${label}`);
      await onChanged();
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message?: string }).message)
          : "Failed to remove site";
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  async function attachDomain() {
    const host = domain.trim().toLowerCase();
    if (host.length < 4) {
      toast.error("Enter a hostname like app.example.com");
      return;
    }
    setBusy(true);
    try {
      await api().post(`/v1/instances/${instance.id}/domains`, {
        domain: host,
        routeLabel: domainRoute,
      });
      toast.success(`Attached ${host} → ${domainRoute}`);
      setDomain("");
      await onChanged();
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message?: string }).message)
          : "Failed to attach domain";
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  async function detachDomain(host: string) {
    setBusy(true);
    try {
      await api().del(`/v1/instances/${instance.id}/domains/${encodeURIComponent(host)}`);
      toast.success(`Removed ${host}`);
      await onChanged();
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message?: string }).message)
          : "Failed to remove domain";
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  async function unpublish(hostPort: number) {
    setBusy(true);
    try {
      await api().del(`/v1/instances/${instance.id}/ports/${hostPort}`);
      toast.success(`Removed public port ${hostPort}`);
      await onChanged();
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message?: string }).message)
          : "Failed to remove port";
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div className="max-w-sm min-w-0">
        <CopyField value={instance.sshHost || "—"} label="Public IP Address" />
        {instance.ipv6 ? (
          <CopyField value={instance.ipv6} label="IPv6 Address" />
        ) : null}
      </div>

      <div>
        <h2 className="text-sm font-medium text-text">Sites</h2>
        <p className="mt-1 text-sm text-text-muted">
          Host several HTTP apps on this instance. Each site gets a NairaCloud HTTPS address and an origin port.
          The default <span className="font-mono">web</span> site uses <span className="font-mono">{"{hostname}.nairacloud.xyz"}</span>;
          other labels use <span className="font-mono">{"{label}-{hostname}.nairacloud.xyz"}</span>. If the
          NairaCloud address is not resolving yet, use the <span className="font-mono">sslip.io</span> fallback next
          to it. Run each app on its origin port bound to <span className="font-mono">0.0.0.0</span>. HTTPS is
          handled for you; unknown hostnames return 404.
        </p>

        <ul className="mt-4 space-y-4">
          {routes.map((r) => {
            const primary = r.url || platformWebsiteUrl(instance) || r.sslipUrl || "—";
            const fallback = r.sslipUrl && r.sslipUrl !== primary ? r.sslipUrl : null;
            return (
              <li key={r.label}>
                <DashCard className="min-w-0 space-y-3 overflow-hidden">
                  <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-mono text-sm font-medium text-text" title={r.label}>
                        {r.label}
                      </p>
                      <p className="mt-0.5 truncate font-mono text-xs text-text-muted" title={r.hostname}>
                        {r.hostname ||
                          (r.label === "web"
                            ? `${instance.hostname}.nairacloud.xyz`
                            : `${r.label}-${instance.hostname}.nairacloud.xyz`)}
                      </p>
                    </div>
                    {routes.length > 1 ? (
                      <SecondaryButton
                        onClick={() => void removeSite(r.label)}
                        disabled={busy || !running}
                        className="shrink-0 border-danger/40 text-danger hover:border-danger hover:bg-danger/10"
                      >
                        Remove
                      </SecondaryButton>
                    ) : null}
                  </div>
                  <div className="min-w-0 max-w-xl">
                    <CopyField value={primary} label="NairaCloud HTTPS URL" />
                  </div>
                  {fallback ? (
                    <div className="min-w-0 max-w-xl">
                      <CopyField value={fallback} label="sslip fallback (if .nairacloud.xyz is not resolving)" />
                    </div>
                  ) : null}
                  <div className="flex min-w-0 flex-wrap items-end gap-3">
                    <label className="min-w-0">
                      <span className="mb-1.5 block text-xs font-medium text-text-muted">
                        Origin port
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={65535}
                        value={originDrafts[r.label] ?? String(r.originPort)}
                        onChange={(e) =>
                          setOriginDrafts((prev) => ({ ...prev, [r.label]: e.target.value }))
                        }
                        disabled={busy || !running}
                        className="w-36 rounded-md border border-border-subtle bg-surface px-3 py-2 font-mono text-sm text-text outline-none focus:border-accent disabled:opacity-50"
                      />
                    </label>
                    <SecondaryButton
                      onClick={() => void saveOrigin(r.label)}
                      disabled={busy || !running}
                      className="shrink-0"
                    >
                      Save origin
                    </SecondaryButton>
                  </div>
                  {(r.customDomains ?? []).length > 0 ? (
                    <ul className="space-y-2 border-t border-border-faint pt-3">
                      {(r.customDomains ?? []).map((d) => (
                        <li key={d} className="flex min-w-0 items-center justify-between gap-3">
                          <span className="min-w-0 truncate font-mono text-sm text-text" title={d}>
                            {d}
                          </span>
                          <SecondaryButton onClick={() => void detachDomain(d)} disabled={busy}>
                            Remove
                          </SecondaryButton>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </DashCard>
              </li>
            );
          })}
        </ul>

        <div className="mt-4">
          <h3 className="text-sm font-medium text-text">Add a site</h3>
          <p className="mt-1 text-sm text-text-muted">
            Example: label <span className="font-mono">api</span> on port{" "}
            <span className="font-mono">3000</span> →{" "}
            <span className="font-mono">api-{instance.hostname || "host"}.nairacloud.xyz</span>
          </p>
          <div className="mt-3 flex min-w-0 flex-wrap items-end gap-3">
            <label className="min-w-0">
              <span className="mb-1.5 block text-xs font-medium text-text-muted">
                Label
              </span>
              <input
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value.toLowerCase())}
                disabled={busy || !running || atSiteCap}
                className="w-36 rounded-md border border-border-subtle bg-surface px-3 py-2 font-mono text-sm text-text outline-none focus:border-accent disabled:opacity-50"
                placeholder="api"
              />
            </label>
            <label className="min-w-0">
              <span className="mb-1.5 block text-xs font-medium text-text-muted">
                Origin port
              </span>
              <input
                type="number"
                min={1}
                max={65535}
                value={newOrigin}
                onChange={(e) => setNewOrigin(e.target.value)}
                disabled={busy || !running || atSiteCap}
                className="w-36 rounded-md border border-border-subtle bg-surface px-3 py-2 font-mono text-sm text-text outline-none focus:border-accent disabled:opacity-50"
              />
            </label>
            <PrimaryButton
              onClick={() => void addSite()}
              disabled={busy || !running || atSiteCap || !newLabel.trim()}
              className="shrink-0"
            >
              Add site
            </PrimaryButton>
          </div>
          {atSiteCap ? (
            <p className="mt-2 text-xs text-warninging">Site limit reached (max 10 per instance).</p>
          ) : null}
        </div>
      </div>

      <div>
        <h2 className="text-sm font-medium text-text">Custom domain</h2>
        <p className="mt-1 text-sm text-text-muted">
          Point an A record at{" "}
          <span className="font-mono">{instance.sshHost || "the public IP"}</span>{" "}
          {instance.ipv6 ? (
            <>
              <span className="text-text-muted">(or an AAAA record at </span>
              <span className="font-mono">{instance.ipv6}</span>
              <span className="text-text-muted">for IPv6)</span>
            </>
          ) : null}
          , then attach the hostname to one of the sites above. Keep the record <strong>DNS-only</strong> if your
          provider offers a proxy (Cloudflare orange cloud).
        </p>
        <div className="mt-3 flex min-w-0 flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1">
            <span className="mb-1.5 block text-xs font-medium text-text-muted">
              Hostname
            </span>
            <input
              type="text"
              value={domain}
              onChange={(e) => setDomain(e.target.value.toLowerCase())}
              disabled={busy || !running}
              className="w-full min-w-0 rounded-md border border-border-subtle bg-surface px-3 py-2 font-mono text-sm text-text outline-none focus:border-accent disabled:opacity-50"
              placeholder="app.example.com"
            />
          </label>
          <label className="min-w-0">
            <span className="mb-1.5 block text-xs font-medium text-text-muted">
              Site
            </span>
            <select
              value={domainRoute}
              onChange={(e) => setDomainRoute(e.target.value)}
              disabled={busy || !running}
              className="w-36 rounded-md border border-border-subtle bg-surface px-3 py-2 font-mono text-sm text-text outline-none focus:border-accent disabled:opacity-50"
            >
              {routes.map((r) => (
                <option key={r.label} value={r.label}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
          <PrimaryButton
            onClick={() => void attachDomain()}
            disabled={busy || !running || domain.trim().length < 4}
            className="shrink-0"
          >
            Attach
          </PrimaryButton>
        </div>
      </div>

      <DashCard className="border-warning/30 bg-warning/5">
        <p className="text-sm text-text">
          Publish a TCP port only for databases, games, MQTT, or other non-HTTP traffic. Websites
          use the HTTPS URLs above — they do not need a public host port.
        </p>
      </DashCard>

      <div>
        <h2 className="text-sm font-medium text-text">Publish a TCP port</h2>
        <p className="mt-1 text-sm text-text-muted">
          Your service listens inside the instance (for example <span className="font-mono">5432</span>).
          We assign a public host port on the public IP —{" "}
          <span className="font-mono">tcp://{instance.sshHost || "PUBLIC_IP"}:23080</span>.
        </p>
        <div className="mt-3 flex min-w-0 flex-wrap items-end gap-3">
          <label className="min-w-0">
            <span className="mb-1.5 block text-xs font-medium text-text-muted">
              Container port
            </span>
            <input
              type="number"
              min={1}
              max={65535}
              value={containerPort}
              onChange={(e) => setContainerPort(e.target.value)}
              disabled={busy || !running || atCap}
              className="w-36 rounded-md border border-border-subtle bg-surface px-3 py-2 font-mono text-sm text-text outline-none focus:border-accent disabled:opacity-50"
              placeholder="8080"
            />
          </label>
          <PrimaryButton
            onClick={() => void publish()}
            disabled={busy || !running || atCap}
            className="shrink-0"
          >
            {busy ? "Working…" : "Publish port"}
          </PrimaryButton>
        </div>
        {!running ? (
          <p className="mt-2 text-xs text-text-muted">Start the instance before publishing ports.</p>
        ) : null}
        {atCap ? (
          <p className="mt-2 text-xs text-warninging">Port limit reached (max 10 including SSH).</p>
        ) : null}
      </div>

      <div>
        <h2 className="text-sm font-medium text-text">Published ports</h2>
        <p className="mt-1 text-sm text-text-muted">
          SSH stays on port {instance.sshPort || "—"}. Service ports below are reachable from the internet.
        </p>
      </div>

      {servicePorts.length === 0 ? (
        <p className="text-sm text-text-muted">No app ports published yet.</p>
      ) : (
        <DashCard padding={false} className="overflow-hidden">
          <ul className="divide-y divide-border-faint">
            {servicePorts.map((m) => {
              const url = instance.sshHost ? `tcp://${instance.sshHost}:${m.hostPort}` : `:${m.hostPort}`;
              return (
                <li
                  key={`${m.hostPort}:${m.containerPort}`}
                  className="flex min-w-0 flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <CopyField value={url} label="Public URL" />
                    <p className="font-mono text-xs text-text-muted">
                      host {m.hostPort} → container {m.containerPort}
                    </p>
                  </div>
                  <SecondaryButton
                    onClick={() => void unpublish(m.hostPort)}
                    disabled={busy}
                    className="shrink-0 border-danger/40 text-danger hover:border-danger hover:bg-danger/10"
                  >
                    Remove
                  </SecondaryButton>
                </li>
              );
            })}
          </ul>
        </DashCard>
      )}

      <div>
        <h2 className="text-sm font-medium text-text">Platform network defaults</h2>
        <p className="mt-1 text-sm text-text-muted">
          Documented platform defaults — not editable per-instance firewall rules.
        </p>
      </div>

      <DashCard padding={false} className="overflow-x-auto">
        <table className="w-full min-w-[600px] text-left text-sm">
          <thead>
            <tr className="border-b border-border-subtle text-xs font-medium text-text-muted">
              <th className="px-4 py-2.5 font-medium">Protocol</th>
              <th className="px-4 py-2.5 font-medium">Port Range</th>
              <th className="px-4 py-2.5 font-medium">Action</th>
              <th className="px-4 py-2.5 font-medium">Notes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-faint">
            <FirewallRow p="TCP" port="22" rule="Allow" note="SSH access (platform default)" />
            <FirewallRow p="TCP" port="80 / 443" rule="Allow" note="Node edge — Host routing + Let's Encrypt" />
            <FirewallRow p="TCP" port="25" rule="Block" note="Outbound SMTP blocked (anti-spam)" block />
            <FirewallRow p="TCP" port="published" rule="Allow" note="Non-HTTP TCP on high host ports" />
          </tbody>
        </table>
      </DashCard>
    </div>
  );
}

function FirewallRow({ p, port, rule, note, block }: { p: string; port: string; rule: string; note: string; block?: boolean }) {
  return (
    <tr className={`transition-colors hover:bg-surface-hover/40 ${block ? "bg-danger/5" : ""}`}>
      <td className={`px-4 py-3 font-mono text-xs ${block ? "text-danger" : "text-text"}`}>{p}</td>
      <td className={`px-4 py-3 font-mono text-xs ${block ? "text-danger" : "text-text"}`}>{port}</td>
      <td className="px-4 py-3">
        <span className={`inline-flex items-center rounded-sm px-2 py-0.5 text-xs font-medium ${block ? "bg-danger/10 text-danger" : "bg-success/10 text-success"}`}>{rule}</span>
      </td>
      <td className={`px-4 py-3 text-xs ${block ? "text-danger/80" : "text-text-muted"}`}>{note}</td>
    </tr>
  );
}

function BackupsTab({ planName }: { planName: string }) {
  return (
    <DashCard className="max-w-xl py-8 text-center">
      <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-md border border-border-subtle bg-surface text-text-muted">
        <HardDrive size={20} weight="fill" />
      </div>
      <h2 className="text-sm font-medium text-text">Backups unavailable</h2>
      <p className="mt-2 text-sm leading-relaxed text-text-muted">
        Backups are not available yet{planName ? ` on the ${planName} plan` : " on this plan"}. Snapshot scheduling and restore will appear here when the backups API ships.
      </p>
    </DashCard>
  );
}

function SettingsTab({
  instanceId,
  hostname,
  autoRenew,
  plan,
  installedApp,
  appUrl,
  websiteUrl,
  onAutoRenewChange,
  onChanged,
  onRequestRebuild,
  onRequestDestroy,
}: {
  instanceId: string;
  hostname: string;
  autoRenew: boolean;
  plan: Plan | null;
  installedApp: Instance["installedApp"];
  appUrl?: string | null;
  websiteUrl?: string | undefined;
  onAutoRenewChange: (v: boolean) => void;
  onChanged: () => void;
  onRequestRebuild: () => void;
  onRequestDestroy: () => void;
}) {
  const [name, setName] = useState(hostname);
  const [renewing, setRenewing] = useState(false);
  const [removingApp, setRemovingApp] = useState(false);
  const [upgrading, setUpgrading] = useState(false);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [upgradePlanId, setUpgradePlanId] = useState<string>("");
  const valid = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(name.trim()) && name.trim().length >= 3 && name.trim().length <= 24;

  useEffect(() => {
    void (async () => {
      try {
        const pl = (await api().get("/v1/plans")) as Plan[];
        setPlans((pl ?? []).filter((p) => p.status === "ACTIVE"));
      } catch {
        /* ignore */
      }
    })();
  }, []);

  const upgradeOptions = plans.filter((p) => {
    if (!plan) return true;
    if (p.id === plan.id) return false;
    return p.ramMb > plan.ramMb || p.cpu > plan.cpu || p.storageGb > plan.storageGb || p.priceNgn > plan.priceNgn;
  });

  const toggleAutoRenew = async () => {
    const next = !autoRenew;
    setRenewing(true);
    try {
      await api().patch(`/v1/instances/${instanceId}`, { autoRenew: next });
      onAutoRenewChange(next);
      toast.success(next ? "Auto-renew enabled" : "Auto-renew disabled");
    } catch (err) {
      notifyError(err, "We couldn’t update auto-renew.");
    } finally {
      setRenewing(false);
    }
  };

  const uninstallApp = async () => {
    setRemovingApp(true);
    try {
      await api().del(`/v1/instances/${instanceId}/app`);
      toast.success("App removed — cluster is empty on the same plan");
      onChanged();
    } catch (err) {
      notifyError(err, "We couldn’t remove this app.");
    } finally {
      setRemovingApp(false);
    }
  };

  const upgradePlan = async () => {
    if (!upgradePlanId) {
      toast.error("Choose a larger plan");
      return;
    }
    setUpgrading(true);
    try {
      const res = (await api().post(`/v1/instances/${instanceId}/upgrade-plan`, {
        planId: upgradePlanId,
      })) as { message?: string };
      toast.success(res.message || "Plan upgraded");
      onChanged();
    } catch (err) {
      notifyError(err, "We couldn’t upgrade this plan.");
    } finally {
      setUpgrading(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <section>
        <h2 className="mb-3 text-sm font-medium text-text">Cluster &amp; app</h2>
        <DashCard className="space-y-3">
          <p className="text-sm text-text-muted">
            Main site:{" "}
            <span className="font-mono text-text-secondary">
              {websiteUrl || `https://${hostname}.nairacloud.xyz`}
            </span>
          </p>
          {installedApp ? (
            <>
              <p className="text-sm text-text-muted">
                App ({installedApp.name || installedApp.slug}) id{" "}
                <span className="font-mono text-accent">{installedApp.installId}</span>
                {appUrl ? (
                  <>
                    {" "}
                    → <span className="font-mono text-text-secondary">{appUrl}</span>
                  </>
                ) : null}
              </p>
              <p className="text-xs text-text-muted">
                Remove the app to return an empty cluster on the same plan. Upgrade the plan first if you need a bigger box.
              </p>
              <SecondaryButton disabled={removingApp} onClick={() => void uninstallApp()}>
                {removingApp ? "Removing…" : "Remove app (empty cluster)"}
              </SecondaryButton>
            </>
          ) : (
            <p className="text-sm text-text-muted">Empty cluster — install an app from the marketplace when you are ready.</p>
          )}
        </DashCard>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-medium text-text">Upgrade plan</h2>
        <DashCard className="space-y-3">
          <p className="text-sm text-text-muted">
            Current plan: <span className="font-mono text-text">{plan?.name ?? "—"}</span>. Upgrade keeps this cluster and any installed app.
          </p>
          {upgradeOptions.length === 0 ? (
            <p className="text-xs text-text-muted">You are already on the largest available plan.</p>
          ) : (
            <>
              <select
                value={upgradePlanId}
                onChange={(e) => setUpgradePlanId(e.target.value)}
                className="w-full rounded-sm border border-border bg-control px-3 py-2 font-mono text-sm text-text focus:border-accent focus:outline-none"
              >
                <option value="">Select a larger plan…</option>
                {upgradeOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.cpu} vCPU / {p.ramMb / 1024}GB · ₦{p.priceNgn.toLocaleString("en-NG")}/mo
                  </option>
                ))}
              </select>
              <PrimaryButton disabled={upgrading || !upgradePlanId} onClick={() => void upgradePlan()}>
                {upgrading ? "Upgrading…" : "Upgrade plan"}
              </PrimaryButton>
            </>
          )}
        </DashCard>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-medium text-text">Rename cluster</h2>
        <DashCard>
          <label htmlFor="rename" className="mb-2 block text-sm text-text-muted">Instance Hostname</label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="flex h-9 flex-1 items-center rounded-sm border border-border-secondary bg-control px-3 focus-within:border-border-hover">
              <input
                id="rename"
                value={name}
                onChange={(e) => setName(e.target.value.toLowerCase())}
                spellCheck={false}
                className="w-full bg-transparent font-mono text-sm text-text focus:outline-none"
              />
              <span className="font-mono text-xs text-text-muted">.nairacloud.xyz</span>
            </div>
            <PrimaryButton
              disabled={!valid || name.trim() === hostname}
              onClick={async () => {
                try {
                  await api().patch(`/v1/instances/${instanceId}`, { hostname: name.trim() });
                  toast.success(`Renamed to ${name.trim()}. The default site is now ${name.trim()}.nairacloud.xyz.`);
                } catch (err) {
                  notifyError(err, "We couldn’t rename this instance.");
                }
              }}
            >
              Save changes
            </PrimaryButton>
          </div>
        </DashCard>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-medium text-text">Billing & Renewal</h2>
        <DashCard className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-sm font-medium text-text">Auto-Renew Subscription</h3>
            <p className="mt-1 max-w-sm text-sm text-text-muted">Auto-renewal via Paystack to prevent the instance from pausing.</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={autoRenew}
            disabled={renewing}
            onClick={() => void toggleAutoRenew()}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-bg disabled:opacity-50 ${autoRenew ? "bg-accent" : "bg-border"}`}
          >
            <span aria-hidden="true" className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-text shadow ring-0 transition duration-200 ease-in-out ${autoRenew ? "translate-x-5" : "translate-x-0"}`} />
          </button>
        </DashCard>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-medium text-danger">Danger Zone</h2>
        <div className="rounded-md border border-danger/30 bg-danger/5">
          <div className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-sm font-medium text-text">Rebuild OS</h3>
              <p className="mt-1 text-sm text-text-muted">Reinstall the operating system. <strong className="text-danger">Disk data will be permanently destroyed.</strong></p>
            </div>
            <SecondaryButton onClick={onRequestRebuild} className="shrink-0 border-danger/40 text-danger hover:border-danger hover:bg-danger/10">
              Rebuild...
            </SecondaryButton>
          </div>
          <div className="border-t border-danger/20" />
          <div className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-sm font-medium text-danger">Destroy instance</h3>
              <p className="mt-1 text-sm text-text-muted">Permanently delete the instance and all its data. <strong className="text-danger">This cannot be undone.</strong></p>
            </div>
            <button
              type="button"
              onClick={onRequestDestroy}
              className="press inline-flex h-9 shrink-0 items-center justify-center rounded-sm bg-danger px-3.5 text-sm font-medium text-bg transition-colors hover:opacity-90"
            >
              Destroy...
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
