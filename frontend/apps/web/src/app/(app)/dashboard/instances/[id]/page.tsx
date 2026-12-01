"use client"

import * as React from "react"
import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { toast } from "sonner"

import { Page, PageHeader } from "@/components/app-shell/page"
import { ErrorState } from "@/components/app-shell/error-state"
import { AreaTimeSeries, BarTimeSeries, ChartCard, TickGauge } from "@/components/charts"
import { formatStorageGB, formatMemoryMB, formatNetworkMB } from "@/lib/format"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { CopyField } from "@/components/shared/copy-field"
import { Icon, type IconName } from "@/components/shared/icon"
import { Segmented } from "@/components/shared/segmented"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { StatusDot } from "@/components/ui/status-dot"
import {
  useAttachDomain,
  useCreateRoute,
  useDeleteInstance,
  useDeleteRoute,
  useInstance,
  useInstanceHealth,
  useInstanceMetrics,
  useInstanceRestart,
  useInstanceStart,
  useInstanceStop,
  usePublishPort,
  usePublishedPorts,
  useRebuildInstance,
  useRemoveDomain,
  useRemovePort,
  useSetPayAsYouGo,
  useSetAutoBackup,
  useUpdateInstance,
  useUpdateRoute,
  useDomainRequest,
  MAX_DOMAINS_PER_INSTANCE,
  useInstanceBackups,
  useCreateBackup,
  useDeleteBackup,
  useRestoreBackup,
  type Instance,
  type SiteRoute,
} from "@/features/instances/instances"
import { useCheckout } from "@/features/billing/billing"
import { useSshKeys } from "@/features/ssh-keys/ssh-keys"
import { notifyError } from "@/lib/notify-error"
import { cn } from "@/lib/utils"

const TABS = [
  { id: "Overview", icon: "server" },
  { id: "Console", icon: "terminal" },
  { id: "Metrics", icon: "activity" },
  { id: "Networking", icon: "network" },
  { id: "Backups", icon: "archive" },
  { id: "Settings", icon: "settings" },
] as const

type Tab = (typeof TABS)[number]["id"]
type MetricRange = "1h" | "24h" | "7d"

const cpuSeries = [{ key: "cpuPct", label: "CPU %", color: "chart-1" as const }]
const ramSeries = [{ key: "ramMb", label: "RAM", color: "chart-2" as const }]
const diskSeries = [{ key: "diskGb", label: "Disk", color: "chart-3" as const }]
const networkSeries = [{ key: "networkMb", label: "Network", color: "chart-4" as const }]

function isRunningStatus(status: string | null | undefined): boolean {
  const key = (status ?? "").trim().toUpperCase()
  return key === "RUNNING" || key === "ACTIVE"
}

/** Order is paid/accepted but the guest is not usable yet. */
function isWaitingStatus(status: string | null | undefined): boolean {
  const key = (status ?? "").trim().toUpperCase()
  return key === "CREATING" || key === "WAITLISTED" || key === "BOOTING" || key === "PROVISIONING"
}

/**
 * A checkout order exists but Paystack was never completed. It must not look
 * like a provisioning instance — offer the customer the payment link instead.
 */
function isAwaitingPayment(instance: Instance): boolean {
  const status = (instance.status ?? "").trim().toUpperCase()
  if (status !== "CREATING") return false
  if (instance.nodeId || instance.subscription) return false
  if ((instance.plan?.priceNgn ?? 0) === 0) return false
  if (instance.partnerBuild) return false
  return true
}

function waitingCopy(instance: Instance): { title: string; body: string; stage: string } {
  const status = (instance.status ?? "").toUpperCase()
  if (isAwaitingPayment(instance)) {
    return {
      title: "Complete your payment",
      stage: "Payment pending",
      body: "This order has not been paid yet, so nothing has been provisioned. Complete the Paystack checkout to start your instance.",
    }
  }
  const manual =
    instance.plan?.allocationMode === "manual" ||
    (instance.plan?.allocationMode == null && Boolean(instance.plan?.dedicated))
  if (status === "WAITLISTED" && manual) {
    return {
      title: "Preparing your cluster",
      stage: "Waiting for allocation",
      body: "Your order is confirmed. We are finishing your dedicated cluster — this can take a little while. This page updates automatically, and we will email you when the instance is ready.",
    }
  }
  if (status === "WAITLISTED") {
    return {
      title: "Waiting for capacity",
      stage: "Queued",
      body: "Your order is confirmed and sitting in the queue until a node has room. This page updates automatically, and we will email you when the instance is ready.",
    }
  }
  return {
    title: "Setting up your instance",
    stage: status === "BOOTING" ? "Booting" : "Provisioning",
    body: "Your cluster has been allocated and the guest is starting. This usually takes a minute or two. Stay on this page — it refreshes on its own, and we email you when it is running.",
  }
}

function formatUptime(seconds: number | null | undefined): string {
  if (seconds == null || seconds < 0) return "—"
  const hours = Math.floor(seconds / 3600)
  if (hours < 1) return "<1h"
  if (hours < 24) return `${hours}h`
  return `${Math.floor(hours / 24)}d ${hours % 24}h`
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—"
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—"
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" })
}

function routesOf(instance: Instance): SiteRoute[] {
  if (instance.routes && instance.routes.length > 0) {
    return instance.routes.map((route) => ({
      ...route,
      hostname:
        route.hostname ||
        (instance.hostname
          ? `${route.label === "web" ? instance.hostname : `${route.label}-${instance.hostname}`}.nairacloud.xyz`
          : ""),
      url:
        route.url ||
        (instance.hostname
          ? `https://${route.label === "web" ? instance.hostname : `${route.label}-${instance.hostname}`}.nairacloud.xyz`
          : ""),
    }))
  }
  return [
    {
      label: "web",
      originPort: instance.webOriginPort ?? 80,
      hostname: instance.hostname ? `${instance.hostname}.nairacloud.xyz` : "",
      url: instance.websiteUrl || (instance.hostname ? `https://${instance.hostname}.nairacloud.xyz` : ""),
      sslipHostname: null,
      sslipUrl: null,
      customDomains: instance.customDomains ?? [],
    },
  ]
}

/** SSH / publish host must be the node public IP, never the Docker bridge IP. */
function isPrivateIp(ip: string): boolean {
  return (
    ip.startsWith("10.") ||
    ip.startsWith("127.") ||
    ip.startsWith("192.168.") ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)
  )
}

function publicHost(instance: Instance): string {
  const candidates = [instance.node?.ip, instance.ip].filter(
    (v): v is string => typeof v === "string" && v.length > 0,
  )
  return candidates.find((ip) => !isPrivateIp(ip)) || candidates[0] || ""
}

/** Safe SSH config Host alias — no trailing dots or odd chars. */
function sshAlias(instance: Instance): string {
  const raw = (instance.hostname || instance.id || "instance").trim().replace(/\.+$/, "")
  const safe = raw.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "instance"
  return `nc-${safe}`
}

function sshCommand(instance: Instance): string {
  const host = publicHost(instance)
  if (!host) return ""
  const port = instance.actualSshPort ?? instance.sshPort
  return `ssh ${port ? `-p ${port} ` : ""}root@${host}`
}

function ssCopyIdCommand(instance: Instance): string {
  const host = publicHost(instance)
  if (!host) return ""
  const port = instance.actualSshPort ?? instance.sshPort
  return `ssh-copy-id ${port ? `-p ${port} ` : ""}-i ~/.ssh/id_ed25519.pub root@${host}`
}

function sshConfigSnippet(instance: Instance): string {
  const host = publicHost(instance)
  const port = instance.actualSshPort ?? instance.sshPort ?? 22
  const alias = sshAlias(instance)
  return `Host ${alias}
  HostName ${host}
  User root
  Port ${port}`
}

export default function InstanceDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const detail = useInstance(id)
  const startInstance = useInstanceStart()
  const stopInstance = useInstanceStop()
  const restartInstance = useInstanceRestart()
  const deleteInstance = useDeleteInstance()
  const rebuildInstance = useRebuildInstance()
  const checkout = useCheckout()
  const { data: sshKeys = [] } = useSshKeys()

  const [tab, setTab] = useState<Tab>("Overview")
  const [confirm, setConfirm] = useState<"rebuild" | "destroy" | null>(null)
  const [rebuildImage, setRebuildImage] = useState("ubuntu-24.04")
  const [rebuildAuthMethod, setRebuildAuthMethod] = useState<"ssh-key" | "password">("ssh-key")
  const [rebuildSshKeyId, setRebuildSshKeyId] = useState<string | null>(null)
  const [rebuildRootPassword, setRebuildRootPassword] = useState("")

  const instance = detail.data
  const status = instance?.status ?? ""
  const running = isRunningStatus(status)
  const paused = status === "Paused" || status === "PAUSED" || status === "SUSPENDED"
  const acting = startInstance.isPending || stopInstance.isPending || restartInstance.isPending || deleteInstance.isPending

  useEffect(() => {
    if (!instance) return
    setRebuildImage(instance.installedApp?.slug || instance.image || "ubuntu-24.04")
    setRebuildAuthMethod(instance.authMethod ?? "ssh-key")
    if (instance.authMethod === "ssh-key" && instance.sshKeyId) {
      setRebuildSshKeyId(instance.sshKeyId)
    }
  }, [instance])

  const runAction = async (action: "START" | "STOP" | "REBOOT") => {
    try {
      if (action === "START") await startInstance.mutateAsync(id)
      if (action === "STOP") await stopInstance.mutateAsync(id)
      if (action === "REBOOT") await restartInstance.mutateAsync(id)
      toast.success(action === "REBOOT" ? "Restart requested" : action === "START" ? "Instance starting" : "Instance stopping")
    } catch (error) {
      notifyError(error, `We couldn't ${action.toLowerCase()} this instance.`)
    }
  }

  const rebuild = async () => {
    try {
      await rebuildInstance.mutateAsync({ id, image: rebuildImage, authMethod: rebuildAuthMethod, rootPassword: rebuildAuthMethod === "password" ? rebuildRootPassword : undefined, sshKeyId: rebuildAuthMethod === "ssh-key" ? rebuildSshKeyId ?? undefined : undefined })
      toast.success("Rebuild started")
      setConfirm(null)
    } catch (error) {
      notifyError(error, "We couldn't rebuild this instance.")
    }
  }

  const destroy = async () => {
    try {
      await deleteInstance.mutateAsync(id)
      toast.success("Instance destroyed")
      router.push("/dashboard/instances")
    } catch (error) {
      notifyError(error, "We couldn't destroy this instance.")
    }
  }

  const completePayment = async () => {
    try {
      const next = await checkout.mutateAsync({ instanceId: id })
      window.location.assign(next.authorization_url)
    } catch (error) {
      notifyError(error, "We couldn't start payment. Please try again.")
    }
  }

  if (detail.error && !instance) {
    return (
      <Page width="wide">
        <PageHeader back={{ label: "Back to instances", href: "/dashboard/instances" }} title="Instance" />
        <ErrorState
          title="We couldn't load this instance"
          description="It may have been removed, or the connection failed. Try again."
          onRetry={() => void detail.refetch()}
          retrying={detail.isFetching}
        />
      </Page>
    )
  }

  if (detail.isPending || !instance) {
    return (
      <Page width="wide">
        <PageHeader back={{ label: "Back to instances", href: "/dashboard/instances" }} title={<Skeleton className="h-8 w-56" />} description={<Skeleton className="h-4 w-72" />} />
        <div className="flex gap-2">
          <Skeleton className="h-9 w-24" />
          <Skeleton className="h-9 w-24" />
          <Skeleton className="h-9 w-24" />
        </div>
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-32 w-full" />
      </Page>
    )
  }

  const connection = sshCommand(instance)
  const website = instance.websiteUrl ?? (instance.hostname ? `https://${instance.hostname}.nairacloud.xyz` : "")
  const plan = instance.plan
  const os = instance.actualImage || instance.os || instance.image || "—"

  if (isWaitingStatus(status)) {
    const copy = waitingCopy(instance)
    const awaitingPayment = isAwaitingPayment(instance)
    return (
      <Page width="narrow">
        <PageHeader
          back={{ label: "Back to instances", href: "/dashboard/instances" }}
          title={<span className="font-mono">{instance.hostname}</span>}
          meta={
            <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
              <StatusDot status={status} />
              {status || "Waiting"}
            </span>
          }
          description={
            <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span className="truncate">{plan?.name ?? "No plan"}</span>
              <span className="truncate">{os}</span>
              <span>{detail.isFetching ? "Refreshing…" : "Auto-refreshing every few seconds"}</span>
            </span>
          }
        />

        <div className="rounded-2xl border border-border-subtle bg-surface/40 p-6 sm:p-8">
          <div className="flex items-start gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-warning/30 bg-warning/10 text-warning">
              <Icon name="clock" size="md" />
            </span>
            <div className="min-w-0 flex-1 space-y-2">
              <p className="text-xs font-medium uppercase tracking-wide text-warning">{copy.stage}</p>
              <h2 className="text-xl font-medium tracking-tight text-foreground">{copy.title}</h2>
              <p className="max-w-xl text-sm text-pretty text-muted-foreground">{copy.body}</p>
            </div>
          </div>

          <ol className="mt-8 grid gap-3 sm:grid-cols-3">
            {[
              {
                done: !awaitingPayment,
                label: "Order received",
                hint: awaitingPayment ? "Awaiting payment" : "Payment confirmed",
              },
              {
                done: !awaitingPayment && status !== "WAITLISTED",
                label: "Cluster allocated",
                hint: awaitingPayment
                  ? "Starts after payment"
                  : status === "WAITLISTED"
                    ? "In progress"
                    : "Done",
              },
              {
                done: false,
                label: "Instance ready",
                hint: "We email you",
              },
            ].map((step) => (
              <li
                key={step.label}
                className={cn(
                  "rounded-xl border px-4 py-3",
                  step.done ? "border-brand/30 bg-brand/5" : "border-border-subtle bg-control/40",
                )}
              >
                <p className="text-sm font-medium text-foreground">{step.label}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{step.hint}</p>
              </li>
            ))}
          </ol>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            {awaitingPayment ? (
              <Button size="sm" onClick={() => void completePayment()} disabled={checkout.isPending}>
                {checkout.isPending ? "Starting checkout…" : "Complete payment"}
              </Button>
            ) : (
              <Button variant="outline" size="sm" onClick={() => void detail.refetch()} disabled={detail.isFetching}>
                <Icon name="refresh" size="xs" />
                {detail.isFetching ? "Checking…" : "Check status"}
              </Button>
            )}
            </div>
          </div>
        </Page>
      )
    }

    return (
      <Page width="wide">
        {instance.quarantine?.active ? (
          <div className="flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4">
            <Icon name="circle-alert" size="md" className="mt-0.5 shrink-0 text-destructive" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-destructive">This instance has been quarantined</p>
              {instance.quarantine.reason ? <p className="mt-1 text-sm text-muted-foreground">Reason: {instance.quarantine.reason}</p> : null}
              <p className="mt-1 text-xs text-muted-foreground">
                {instance.quarantine.appealDeadline
                  ? `You can appeal by ${formatDate(instance.quarantine.appealDeadline)}.`
                  : "Contact support to appeal."}
              </p>
            </div>
        </div>
      ) : null}

      <PageHeader
        back={{ label: "Back to instances", href: "/dashboard/instances" }}
        title={<span className="font-mono">{instance.hostname}</span>}
        meta={
          <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
            <StatusDot status={status} />
            {status || "Unknown"}
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="truncate">{plan?.name ?? "No plan"}</span>
            <span className="truncate">{os}</span>
            <span>{detail.isFetching ? "Refreshing…" : "Auto-refreshing"}</span>
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {running ? (
              <Button variant="outline" size="sm" onClick={() => void runAction("STOP")} disabled={acting}>
                <Icon name="minus" size="xs" />
                {stopInstance.isPending ? "Stopping…" : "Stop"}
              </Button>
            ) : (
              <Button size="sm" onClick={() => void runAction("START")} disabled={acting}>
                <Icon name="play" size="xs" />
                {startInstance.isPending ? "Starting…" : "Start"}
              </Button>
            )}
            {!paused ? (
              <Button variant="outline" size="sm" onClick={() => void runAction("REBOOT")} disabled={acting}>
                <Icon name="refresh" size="xs" />
                {restartInstance.isPending ? "Restarting…" : "Restart"}
              </Button>
            ) : null}
            {!paused ? (
              <Button variant="outline" size="sm" onClick={() => setConfirm("rebuild")}>
                <Icon name="refresh" size="xs" />
                Rebuild
              </Button>
            ) : null}
            <Link href={`/dashboard/usage?instance=${instance.id}`} className="text-xs text-brand-ink underline underline-offset-4 hover:text-brand-ink/80">
              View usage
            </Link>
          </div>
        }
      >
        <div className="flex gap-1 overflow-x-auto border-b border-border" role="tablist" aria-label="Instance sections">
          {TABS.map((item) => {
            const active = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={cn(
                  "flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
                  active ? "border-brand text-foreground" : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
                )}
              >
                <Icon name={item.icon as IconName} size="xs" filled={active} className={active ? "text-brand-ink" : "text-muted-foreground"} />
                {item.id}
              </button>
            )
          })}
        </div>
      </PageHeader>

      {paused ? (
        <div className="rounded-xl border border-warning/40 bg-warning/5 p-4 text-sm text-foreground">
          <strong className="text-warning">Instance paused.</strong> Your prepaid cycle has ended. Renew the subscription to restore access and avoid data loss.
        </div>
      ) : null}

      <div className="pb-8">
        {tab === "Overview" ? <OverviewTab instance={instance} connection={connection} website={website} onManageNetworking={() => setTab("Networking")} /> : null}
        {tab === "Console" ? <ConsoleTab instance={instance} connection={connection} /> : null}
        {tab === "Metrics" ? <MetricsTab id={id} instance={instance} /> : null}
        {tab === "Networking" ? <NetworkingTab instance={instance} onRefresh={() => void detail.refetch()} /> : null}
        {tab === "Backups" ? <BackupsTab instance={instance} /> : null}
        {tab === "Settings" ? <SettingsTab instance={instance} onRequestRebuild={() => setConfirm("rebuild")} onRequestDestroy={() => setConfirm("destroy")} /> : null}
      </div>

      <ConfirmDialog
        open={confirm === "rebuild"}
        title={`Rebuild ${instance.hostname}?`}
        body={
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">The operating system is reinstalled from the image and all data on the disk is destroyed. This action is irreversible.</p>
            <label className="grid gap-1.5">
              <span className="text-xs font-medium text-foreground">Image / app</span>
              <select
                value={rebuildImage}
                onChange={(event) => setRebuildImage(event.target.value)}
                className="h-9 w-full rounded-md border border-input bg-transparent px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <optgroup label="Operating systems">
                  <option value="ubuntu-22.04">Ubuntu 22.04</option>
                  <option value="ubuntu-24.04">Ubuntu 24.04</option>
                  <option value="debian-12">Debian 12</option>
                  <option value="almalinux-9">AlmaLinux 9</option>
                </optgroup>
                {instance.installedApp?.slug ? (
                  <optgroup label="Installed app">
                    <option value={instance.installedApp.slug}>{instance.installedApp.name || instance.installedApp.slug}</option>
                  </optgroup>
                ) : null}
              </select>
            </label>
            <label className="grid gap-1.5">
              <span className="text-xs font-medium text-foreground">Authentication</span>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 cursor-pointer text-sm">
                  <input
                    type="radio"
                    value="ssh-key"
                    checked={rebuildAuthMethod === "ssh-key"}
                    onChange={() => setRebuildAuthMethod("ssh-key")}
                    className="rounded-md border border-input text-brand bg-transparent"
                  />
                  SSH key
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-sm">
                  <input
                    type="radio"
                    value="password"
                    checked={rebuildAuthMethod === "password"}
                    onChange={() => setRebuildAuthMethod("password")}
                    className="rounded-md border border-input text-brand bg-transparent"
                  />
                  Password
                </label>
              </div>
            </label>
            {rebuildAuthMethod === "ssh-key" && (
              <label className="grid gap-1.5">
                <span className="text-xs font-medium text-foreground">SSH key</span>
                <select
                  value={rebuildSshKeyId || ""}
                  onChange={(event) => setRebuildSshKeyId(event.target.value || null)}
                  className="h-9 w-full rounded-md border border-input bg-transparent px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <option value="">Select an SSH key</option>
                  {sshKeys.map((key) => (
                    <option key={key.id} value={key.id}>
                      {key.name} ({key.fingerprint?.slice(0, 12) ?? "—"})
                    </option>
                  ))}
                </select>
                {sshKeys.length === 0 && (
                  <p className="text-xs text-muted-foreground">No SSH keys found. Add one at <a href="/dashboard/ssh-keys" className="text-brand underline">SSH keys</a>.</p>
                )}
              </label>
            )}
            {rebuildAuthMethod === "password" && (
              <div className="space-y-2">
                <label className="grid gap-1.5">
                  <span className="text-xs font-medium text-foreground">Root password</span>
                  <Input
                    type="password"
                    value={rebuildRootPassword}
                    onChange={(event) => setRebuildRootPassword(event.target.value)}
                    placeholder="Strong password (auto-generated if empty)"
                    className="h-9 w-full rounded-md border border-input bg-transparent px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  />
                </label>
                <p className="text-xs text-muted-foreground">Leave empty to auto-generate a strong password. It will be emailed to you after rebuild.</p>
              </div>
            )}
          </div>
        }
        confirmLabel="Rebuild instance"
        destructive
        onClose={() => setConfirm(null)}
        onConfirm={() => void rebuild()}
      />
      <ConfirmDialog
        open={confirm === "destroy"}
        title={`Destroy ${instance.hostname}?`}
        body="The instance and all of its data will be permanently erased from the server and cannot be recovered."
        confirmLabel="Destroy instance"
        destructive
        requireText={instance.hostname ?? ""}
        onClose={() => setConfirm(null)}
        onConfirm={() => void destroy()}
      />
    </Page>
  )
}

function Panel({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("rounded-xl border border-border/70 bg-card", className)}>{children}</div>
}

function SectionHeading({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-3 text-xs font-medium text-muted-foreground">{children}</h2>
}

function PayAsYouGoPanel({ instance }: { instance: Instance }) {
  const setPayg = useSetPayAsYouGo()
  const enabled = Boolean(instance.payAsYouGoEnabled)
  const paidPlan = (instance.plan?.priceNgn ?? 0) > 0

  const toggle = async (next: boolean) => {
    try {
      await setPayg.mutateAsync({ instanceId: instance.id, enabled: next })
      toast.success(next ? "Pay as you go enabled" : "Pay as you go disabled — flat plan price only")
    } catch (error) {
      notifyError(error, "We couldn't update pay as you go.")
    }
  }

  return (
    <section>
      <SectionHeading>Pay as you go</SectionHeading>
      <Panel className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-medium text-foreground">
              {enabled ? "Enabled" : "Off — flat plan price"}
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Pay for the resources you use. Keep the plan base; when the cluster needs more
              CPU or RAM we autoscale it. Extra peak CPU, RAM, and egress above the plan bill
              in naira at platform rates. User counts are not billed. Idle months with no
              extra peak stay at the plan price.
            </p>
            {!paidPlan ? (
              <p className="text-xs text-warning">Requires a paid plan (Starter or higher).</p>
            ) : null}
          </div>
          <Button
            type="button"
            size="sm"
            variant={enabled ? "outline" : "default"}
            disabled={!paidPlan || setPayg.isPending}
            onClick={() => void toggle(!enabled)}
          >
            {setPayg.isPending ? "Saving…" : enabled ? "Disable" : "Enable"}
          </Button>
        </div>
        <p className="text-[11px] text-muted-foreground">
          See upcoming charges on{" "}
          <Link href="/dashboard/usage" className="text-brand-ink hover:underline">
            Usage
          </Link>
          .
        </p>
      </Panel>
    </section>
  )
}

function SpecRow({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 px-4 py-3 transition-colors hover:bg-muted/30 sm:flex-row sm:items-center sm:gap-4">
      <dt className="w-40 shrink-0 text-sm text-muted-foreground">{k}</dt>
      <dd className={cn("min-w-0 break-all text-sm text-foreground", mono && "font-mono text-xs")}>{v}</dd>
    </div>
  )
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <p className="mb-1.5 text-xs font-medium text-muted-foreground">{children}</p>
}

function PublishedPorts({ instance, onManage }: { instance: Instance; onManage: () => void }) {
  const servicePorts = (instance.portMappings ?? []).filter((mapping) => mapping.containerPort !== 22)
  const host = publicHost(instance)

  return (
    <div className="min-w-0 sm:col-span-2">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <FieldLabel>Published ports</FieldLabel>
        <button type="button" onClick={onManage} className="text-xs text-brand-ink hover:text-brand-ink/80">
          Manage in Networking
        </button>
      </div>
      {servicePorts.length === 0 ? (
        <p className="text-sm text-muted-foreground">Only SSH is published. Websites use the HTTPS URL above; use Networking for databases, games, or MQTT.</p>
      ) : (
        <ul className="overflow-hidden rounded-lg border border-border/70">
          {servicePorts.map((mapping) => {
            const url = host ? `tcp://${host}:${mapping.hostPort}` : String(mapping.hostPort)
            return (
              <li key={`${mapping.hostPort}:${mapping.containerPort}`} className="flex min-w-0 items-center justify-between gap-3 border-b border-border/60 px-3 py-2 font-mono text-xs last:border-b-0">
                <span className="min-w-0 truncate text-foreground" title={url}>{url}</span>
                <span className="shrink-0 text-muted-foreground">→ :{mapping.containerPort}</span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function OverviewTab({ instance, connection, website, onManageNetworking }: { instance: Instance; connection: string; website: string; onManageNetworking: () => void }) {
  const health = useInstanceHealth(instance.id)
  const running = isRunningStatus(instance.status)
  const plan = instance.plan
  const healthStatus = (health.data?.status || "").toLowerCase()
  const healthValue =
    healthStatus === "healthy" ? 1 : healthStatus === "degraded" ? 0.55 : healthStatus === "down" ? 0.08 : 0
  const healthColor =
    healthStatus === "healthy" ? "chart-1" : healthStatus === "degraded" ? "chart-3" : "chart-5"
  const serviceCount = health.data?.services?.length ?? 0
  const runningServices =
    health.data?.runningServices ??
    health.data?.services?.filter((s) => {
      const st = s.status.toLowerCase()
      return st === "running" || st === "healthy" || st === "up"
    }).length ??
    0
  const healthSubtitle =
    serviceCount === 0
      ? healthStatus === "healthy" || health.data?.running
        ? "Cluster is up"
        : health.data?.message || "No nested services"
      : `${runningServices} of ${serviceCount} services up`
  const host = publicHost(instance)

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <section>
          <SectionHeading>Connection</SectionHeading>
          {!running ? (
            <div className="mb-4 rounded-lg border border-warning/40 bg-warning/5 p-3">
              <p className="text-sm text-foreground">Instance is <strong className="text-warning">{instance.status}</strong>. Start it before SSH will work.</p>
            </div>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <FieldLabel>SSH command</FieldLabel>
              <CopyField value={connection || "—"} label="SSH command" />
              <p className="mt-1.5 text-[11px] text-muted-foreground">Run this from a terminal to connect to the instance.</p>
            </div>
            <div>
              <FieldLabel>Address</FieldLabel>
              <CopyField value={host || "—"} label="Address" />
            </div>
            <div>
              <FieldLabel>SSH port</FieldLabel>
              <CopyField value={String(instance.actualSshPort ?? instance.sshPort ?? 22)} label="SSH port" />
            </div>
            <details className="sm:col-span-2 rounded-lg border border-border/70 bg-card">
              <summary className="cursor-pointer px-3 py-2.5 text-xs font-medium text-muted-foreground">
                More connection options
              </summary>
              <div className="space-y-4 border-t border-border/60 p-3">
                <div>
                  <FieldLabel>Install your public key</FieldLabel>
                  <CopyField value={ssCopyIdCommand(instance) || "—"} label="Install your public key" />
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    Copies your local <span className="font-mono">~/.ssh/id_ed25519.pub</span> onto this
                    cluster so you can log in without a password.
                  </p>
                </div>
                {host ? (
                  <div>
                    <FieldLabel>SSH config alias</FieldLabel>
                    <CopyField value={sshConfigSnippet(instance)} label="SSH config alias" />
                    <p className="mt-1.5 text-[11px] text-muted-foreground">
                      Paste into <span className="font-mono">~/.ssh/config</span>, then connect with{" "}
                      <span className="font-mono">ssh {sshAlias(instance)}</span>.
                    </p>
                  </div>
                ) : null}
              </div>
            </details>
            <div className="sm:col-span-2">
              <FieldLabel>Website (HTTPS)</FieldLabel>
              <CopyField value={website || "—"} label="Website HTTPS URL" />
            </div>
            {instance.appUrl ? (
              <div className="sm:col-span-2">
                <FieldLabel>App URL</FieldLabel>
                <CopyField value={instance.appUrl} label="App URL" />
              </div>
            ) : null}
            <PublishedPorts instance={instance} onManage={onManageNetworking} />
          </div>
        </section>

        <section>
          <SectionHeading>Configuration</SectionHeading>
          <Panel>
            <dl className="divide-y divide-border/60">
              <SpecRow k="Plan" v={plan?.name ?? "—"} mono />
              <SpecRow k="OS image" v={instance.actualImage || instance.os || instance.image || "—"} mono />
              <SpecRow k="Compute" v={plan ? `${plan.cpu} vCPU, ${plan.ramMb / 1024} GB RAM` : "—"} mono />
              <SpecRow k="Storage" v={plan ? `${plan.storageGb} GB NVMe SSD` : "—"} mono />
              {instance.payAsYouGoEnabled ? (
                <SpecRow
                  k="Live allocation"
                  v={`${instance.allocatedCpu ?? plan?.cpu ?? "—"} vCPU, ${
                    instance.allocatedRamMb
                      ? `${Math.round(instance.allocatedRamMb / 1024)} GB`
                      : plan
                        ? `${plan.ramMb / 1024} GB`
                        : "—"
                  } RAM`}
                  mono
                />
              ) : null}
            </dl>
          </Panel>
        </section>

        <PayAsYouGoPanel instance={instance} />
      </div>

      <div className="space-y-6">
        <section>
          <SectionHeading>Health</SectionHeading>
          <Panel className="p-4">
            {health.data ? (
              <div className="space-y-4">
                <TickGauge
                  value={healthValue}
                  size={170}
                  color={healthColor}
                  label={`Cluster health: ${health.data.status}`}
                >
                  <div className="flex max-w-[7.5rem] flex-col items-center gap-1 px-2">
                    <span className="text-sm font-semibold capitalize leading-none text-foreground">
                      {health.data.status}
                    </span>
                    <span className="text-[11px] leading-snug text-muted-foreground">{healthSubtitle}</span>
                  </div>
                </TickGauge>
                {serviceCount > 0 ? (
                  <ul className="grid gap-2">
                    {health.data.services.map((service) => (
                      <li key={service.name} className="flex items-center justify-between gap-3 text-xs">
                        <span className="truncate text-muted-foreground">{service.name}</span>
                        <span className="flex items-center gap-1.5 capitalize text-foreground">
                          <StatusDot status={service.status} />
                          {service.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-center text-[11px] text-muted-foreground">
                    {health.data.running
                      ? "This cluster has no nested Docker services — the guest itself is the health signal."
                      : health.data.message || "Waiting for the cluster to report health."}
                  </p>
                )}
              </div>
            ) : health.isPending ? (
              <Skeleton className="h-44 w-full" />
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">Health data is unavailable.</p>
            )}
          </Panel>
        </section>

        <section>
          <SectionHeading>Usage</SectionHeading>
          <Panel>
            <dl className="divide-y divide-border/60">
              <SpecRow k="CPU" v={`${(instance.usage?.cpu ?? 0).toFixed(1)}%`} mono />
              <SpecRow k="Memory" v={`${Math.round(instance.usage?.ram ?? 0)} MB`} mono />
              <SpecRow k="Disk" v={`${(instance.usage?.disk ?? 0).toFixed(1)} GB`} mono />
              <SpecRow k="Network" v={`${(instance.usage?.bandwidth ?? 0).toFixed(1)} MB`} mono />
            </dl>
          </Panel>
        </section>

        <section>
          <SectionHeading>Lifecycle</SectionHeading>
          <Panel>
            <dl className="divide-y divide-border/60">
              <SpecRow k="Status" v={instance.status ?? "—"} />
              <SpecRow k="Created" v={formatDateTime(instance.createdAt)} />
              <SpecRow k="Uptime" v={running ? formatUptime(instance.uptimeSeconds) : "—"} mono />
              <SpecRow k="Next billing" v={formatDate(instance.subscription?.nextBillingDate)} />
            </dl>
          </Panel>
        </section>
      </div>
    </div>
  )
}

function ConsoleTab({ instance, connection }: { instance: Instance; connection: string }) {
  const running = isRunningStatus(instance.status)
  const host = publicHost(instance)

  return (
    <div className="max-w-4xl space-y-4">
      <Panel className="space-y-4 p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-lg border border-border/70 bg-muted text-brand-ink">
            <Icon name="terminal" size="sm" />
          </div>
          <div>
            <h2 className="text-sm font-medium text-foreground">Console session</h2>
            <p className="font-mono text-xs text-muted-foreground">{instance.hostname}{host ? ` · ${host}` : ""}</p>
          </div>
        </div>

        {running ? (
          <>
            <div className="space-y-2">
              <FieldLabel>SSH command</FieldLabel>
              <CopyField value={connection || "—"} label="SSH command" />
            </div>
            <div className="overflow-hidden rounded-lg border border-border/70">
              <dl className="divide-y divide-border/60">
                <SpecRow k="Hostname" v={instance.hostname ?? "—"} mono />
                <SpecRow k="Host" v={host || "—"} mono />
                <SpecRow k="Port" v={String(instance.actualSshPort ?? instance.sshPort ?? 22)} mono />
                <SpecRow k="Status" v={instance.status ?? "—"} />
              </dl>
            </div>
          </>
        ) : (
          <div className="rounded-lg border border-warning/40 bg-warning/5 p-3">
            <p className="text-sm text-foreground">The console is only available when the instance is running. Start it to connect.</p>
          </div>
        )}

        <p className="text-xs leading-relaxed text-muted-foreground">
          Use SSH for a full interactive shell. To install your public key for passwordless access, run{" "}
          <span className="font-mono text-foreground">{ssCopyIdCommand(instance) || "ssh-copy-id root@<ip>"}</span> from your local machine.
        </p>
      </Panel>
    </div>
  )
}

function MetricsTab({ id, instance }: { id: string; instance: Instance }) {
  const [range, setRange] = useState<MetricRange>("24h")
  const metrics = useInstanceMetrics(id, range)
  const data = useMemo(
    () =>
      metrics.data?.points.map((point) => ({
        date: point.timestamp ?? "",
        cpuPct: point.cpuPct ?? 0,
        ramMb: point.ramMb ?? 0,
        diskGb: point.diskGb ?? 0,
        networkMb: point.networkMb ?? 0,
      })) ?? [],
    [metrics.data],
  )

  return (
    <div className="max-w-5xl space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-medium text-foreground">Live metrics</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Resource usage on your {instance.plan?.name ?? "instance"} plan. Updates automatically every 15 seconds.
          </p>
        </div>
        <Segmented
          value={range}
          onChange={setRange}
          label="Metrics range"
          size="sm"
          options={[
            { value: "1h", label: "1H" },
            { value: "24h", label: "24H" },
            { value: "7d", label: "7D" },
          ]}
        />
      </div>

      {metrics.data && metrics.data.points.length === 0 && !metrics.isPending ? (
        <Panel className="py-10 text-center">
          <p className="text-sm font-medium text-foreground">No metrics yet</p>
          <p className="mt-2 text-sm text-muted-foreground">Samples appear once our server starts reporting usage for this range.</p>
        </Panel>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <ChartCard title="CPU utilization" icon="cpu" loading={metrics.isPending} error={metrics.error} onRetry={() => void metrics.refetch()}>
            <AreaTimeSeries data={data} series={cpuSeries} height={170} />
          </ChartCard>
          <ChartCard title="Memory usage" icon="activity" loading={metrics.isPending} error={metrics.error} onRetry={() => void metrics.refetch()}>
            <AreaTimeSeries data={data} series={ramSeries} height={170} format={formatMemoryMB} />
          </ChartCard>
          <ChartCard title="Disk usage" icon="database" loading={metrics.isPending} error={metrics.error} onRetry={() => void metrics.refetch()}>
            <BarTimeSeries data={data} series={diskSeries} height={170} format={formatStorageGB} />
          </ChartCard>
          <ChartCard title="Network traffic" icon="network" loading={metrics.isPending} error={metrics.error} onRetry={() => void metrics.refetch()}>
            <BarTimeSeries data={data} series={networkSeries} height={170} format={formatNetworkMB} />
          </ChartCard>
        </div>
      )}
      <p className="font-mono text-[10px] text-muted-foreground">Resource usage · range {range}</p>
    </div>
  )
}

function NetworkingTab({ instance, onRefresh }: { instance: Instance; onRefresh: () => void }) {
  const { data: publishedPorts = [] } = usePublishedPorts()
  const nodePorts: number[] = instance.nodeId
    ? publishedPorts
        .filter((published) => published.nodeId === instance.nodeId)
        .flatMap((published) => published.portMappings.map((mapping) => mapping.hostPort))
    : []
  const routes = useMemo(() => routesOf(instance), [instance])
  const [containerPort, setContainerPort] = useState("8080")
  const [domain, setDomain] = useState("")
  const [domainRoute, setDomainRoute] = useState(routes[0]?.label ?? "web")
  const [newLabel, setNewLabel] = useState("")
  const [newOrigin, setNewOrigin] = useState("3000")
  const [requestAmount, setRequestAmount] = useState(1)
  const [originDrafts, setOriginDrafts] = useState<Record<string, string>>({})

  const updateRoute = useUpdateRoute()
  const createRoute = useCreateRoute()
  const deleteRoute = useDeleteRoute()
  const attachDomain = useAttachDomain()
  const removeDomain = useRemoveDomain()
  const publishPort = usePublishPort()
  const removePort = useRemovePort()
  const requestMoreDomains = useDomainRequest(instance.id)

  const host = publicHost(instance)
  const running = isRunningStatus(instance.status)
  const servicePorts = (instance.portMappings ?? []).filter((mapping) => mapping.containerPort !== 22)
  const atCap = (instance.portMappings?.length ?? 1) >= 10
  const atSiteCap = routes.length >= 10

  const allCustomDomains = routes.flatMap((r) => r.customDomains ?? [])
  const domainCount = allCustomDomains.length
  const atDomainCap = domainCount >= MAX_DOMAINS_PER_INSTANCE

  const activeDomainRoute = routes.some((route) => route.label === domainRoute) ? domainRoute : routes[0]?.label ?? "web"
  const busy = updateRoute.isPending || createRoute.isPending || deleteRoute.isPending || attachDomain.isPending || removeDomain.isPending || publishPort.isPending || removePort.isPending || requestMoreDomains.isPending

  const saveOrigin = async (label: string) => {
    const originPort = Number(originDrafts[label] ?? "")
    if (!Number.isInteger(originPort) || originPort < 1 || originPort > 65535) {
      toast.error("Origin port must be 1–65535")
      return
    }
    try {
      await updateRoute.mutateAsync({ id: instance.id, label, originPort })
      toast.success(`${label} origin set to :${originPort}`)
      onRefresh()
    } catch (error) {
      notifyError(error, "We couldn't update the origin port.")
    }
  }

  const addSite = async () => {
    const label = newLabel.trim().toLowerCase()
    const originPort = Number(newOrigin)
    if (!label) {
      toast.error("Enter a site label like api or docs")
      return
    }
    if (!Number.isInteger(originPort) || originPort < 1 || originPort > 65535) {
      toast.error("Origin port must be 1–65535")
      return
    }
    try {
      await createRoute.mutateAsync({ id: instance.id, label, originPort })
      toast.success(`Site ${label} added`)
      setNewLabel("")
      setNewOrigin("3000")
      onRefresh()
    } catch (error) {
      notifyError(error, "We couldn't add that site.")
    }
  }

  const removeSite = async (label: string) => {
    try {
      await deleteRoute.mutateAsync({ id: instance.id, label })
      toast.success(`Removed site ${label}`)
      onRefresh()
    } catch (error) {
      notifyError(error, "We couldn't remove that site.")
    }
  }

  const attach = async () => {
    const hostname = domain.trim().toLowerCase()
    if (hostname.length < 4) {
      toast.error("Enter a hostname like app.example.com")
      return
    }
    if (atDomainCap) {
      // Already at the 3-domain limit — ask the customer to request more.
      try {
        await requestMoreDomains.mutateAsync({ domain: hostname, amount: requestAmount })
        toast.success(`Requested ${requestAmount} more domain(s). An admin will review it shortly.`)
        setDomain("")
        setRequestAmount(1)
        onRefresh()
      } catch (error) {
        notifyError(error, "We couldn't submit your domain increase request.")
      }
      return
    }
    try {
      await attachDomain.mutateAsync({ id: instance.id, domain: hostname, routeLabel: activeDomainRoute })
      toast.success(`Attached ${hostname} → ${activeDomainRoute}`)
      setDomain("")
      onRefresh()
    } catch (error: any) {
      // Backend returns 403 DOMAIN_LIMIT when the instance already has 3 domains
      // and creates a pending review request automatically.
      if (error?.status === 403 || error?.message?.includes("limit")) {
        try {
          await requestMoreDomains.mutateAsync({ domain: hostname, amount: requestAmount })
          toast.success(`You've reached the 3-domain limit. Requested ${requestAmount} more — an admin will review it shortly.`)
          setDomain("")
          setRequestAmount(1)
          onRefresh()
        } catch (err) {
          notifyError(err, "We couldn't submit your domain increase request.")
        }
      } else {
        notifyError(error, "We couldn't attach that domain.")
      }
    }
  }

  const detach = async (hostname: string) => {
    try {
      await removeDomain.mutateAsync({ id: instance.id, domain: hostname })
      toast.success(`Removed ${hostname}`)
      onRefresh()
    } catch (error) {
      notifyError(error, "We couldn't remove that domain.")
    }
  }

  const publish = async () => {
    const port = Number(containerPort)
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      toast.error("Enter a container port between 1 and 65535")
      return
    }
    try {
      const result = await publishPort.mutateAsync({ id: instance.id, containerPort: port, protocol: "tcp" })
      toast.success(result.publicUrl ? `Published — open ${result.publicUrl}` : `Published on host port ${result.hostPort}`)
      onRefresh()
    } catch (error) {
      notifyError(error, "We couldn't publish that port.")
    }
  }

  const unpublish = async (hostPort: number) => {
    try {
      await removePort.mutateAsync({ id: instance.id, hostPort })
      toast.success(`Removed public port ${hostPort}`)
      onRefresh()
    } catch (error) {
      notifyError(error, "We couldn't remove that port.")
    }
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div className="grid max-w-xl gap-3">
        <div>
          <FieldLabel>Public IP address</FieldLabel>
          <CopyField value={host || "—"} label="Public IP address" />
        </div>
      </div>

      <section>
        <h2 className="text-sm font-medium text-foreground">Sites</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Host several HTTP apps on this instance. Each site gets a NairaCloud HTTPS address and an origin port. Run each app on its origin port bound to <span className="font-mono">0.0.0.0</span>; HTTPS is handled for you.
        </p>

        <ul className="mt-4 space-y-4">
          {routes.map((route) => {
            const primary =
              route.url ||
              instance.websiteUrl ||
              route.sslipUrl ||
              (instance.hostname ? `https://${instance.hostname}.nairacloud.xyz` : "")
            const fallback = route.sslipUrl && route.sslipUrl !== primary ? route.sslipUrl : null
            return (
              <li key={route.label}>
                <Panel className="min-w-0 space-y-3 overflow-hidden p-4">
                  <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-mono text-sm font-medium text-foreground" title={route.label}>{route.label}</p>
                      <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground" title={route.hostname ?? ""}>
                        {route.hostname || (route.label === "web" ? `${instance.hostname}.nairacloud.xyz` : `${route.label}-${instance.hostname}.nairacloud.xyz`)}
                      </p>
                    </div>
                    {routes.length > 1 ? (
                      <Button variant="outline" size="sm" onClick={() => void removeSite(route.label)} disabled={busy || !running} className="shrink-0 border-destructive/40 text-destructive hover:bg-destructive/10">
                        Remove
                      </Button>
                    ) : null}
                  </div>
                  <div className="min-w-0 max-w-xl">
                    <FieldLabel>NairaCloud HTTPS URL</FieldLabel>
                    <CopyField value={primary} label="NairaCloud HTTPS URL" />
                  </div>
                  {fallback ? (
                    <div className="min-w-0 max-w-xl">
                      <FieldLabel>sslip fallback</FieldLabel>
                      <CopyField value={fallback} label="sslip fallback" />
                    </div>
                  ) : null}
                  <div className="flex min-w-0 flex-wrap items-end gap-3">
                    <label className="min-w-0">
                      <FieldLabel>Origin port</FieldLabel>
                      <Input
                        type="number"
                        min={1}
                        max={65535}
                        value={originDrafts[route.label] ?? String(route.originPort)}
                        onChange={(event) => setOriginDrafts((current) => ({ ...current, [route.label]: event.target.value }))}
                        disabled={busy || !running}
                        className="w-36 font-mono"
                      />
                    </label>
                    <Button variant="outline" size="sm" onClick={() => void saveOrigin(route.label)} disabled={busy || !running} className="shrink-0">
                      Save origin
                    </Button>
                  </div>
                  {(route.customDomains ?? []).length > 0 ? (
                    <ul className="space-y-2 border-t border-border/60 pt-3">
                      {(route.customDomains ?? []).map((customDomain) => (
                        <li key={customDomain} className="flex min-w-0 items-center justify-between gap-3">
                          <span className="min-w-0 truncate font-mono text-sm text-foreground" title={customDomain}>{customDomain}</span>
                          <Button variant="outline" size="sm" onClick={() => void detach(customDomain)} disabled={busy}>Remove</Button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </Panel>
              </li>
            )
          })}
        </ul>

        <div className="mt-4">
          <h3 className="text-sm font-medium text-foreground">Add a site</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Example: label <span className="font-mono">api</span> on port <span className="font-mono">3000</span> → <span className="font-mono">api-{instance.hostname || "host"}.nairacloud.xyz</span>
          </p>
          <div className="mt-3 flex min-w-0 flex-wrap items-end gap-3">
            <label className="min-w-0">
              <FieldLabel>Label</FieldLabel>
              <Input value={newLabel} onChange={(event) => setNewLabel(event.target.value.toLowerCase())} disabled={busy || !running || atSiteCap} className="w-36 font-mono" placeholder="api" />
            </label>
            <label className="min-w-0">
              <FieldLabel>Origin port</FieldLabel>
              <Input type="number" min={1} max={65535} value={newOrigin} onChange={(event) => setNewOrigin(event.target.value)} disabled={busy || !running || atSiteCap} className="w-36 font-mono" />
            </label>
            <Button size="sm" onClick={() => void addSite()} disabled={busy || !running || atSiteCap || !newLabel.trim()} className="shrink-0">Add site</Button>
          </div>
          {atSiteCap ? <p className="mt-2 text-xs text-warning">Site limit reached (max 10 per instance).</p> : null}
        </div>
      </section>

      <section>
        <h2 className="text-sm font-medium text-foreground">Custom domain</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Point an A record at <span className="font-mono">{host || "the public IP"}</span>, then attach the hostname to one of the sites above. Keep the record DNS-only if your provider offers a proxy.
        </p>
        <div className="mt-2 min-w-0">
          <p className="text-xs font-medium text-muted-foreground">
            {domainCount} of {MAX_DOMAINS_PER_INSTANCE} custom domains used
          </p>
        </div>
        <div className="mt-3 flex min-w-0 flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1">
            <FieldLabel>Hostname</FieldLabel>
            <Input value={domain} onChange={(event) => setDomain(event.target.value.toLowerCase())} disabled={busy || !running || atDomainCap} className="w-full min-w-0 font-mono" placeholder="app.example.com" />
          </label>
          {atDomainCap ? (
            <>
              <label className="min-w-0 w-32">
                <FieldLabel>How many more</FieldLabel>
                <Input type="number" min={1} max={10} value={requestAmount} onChange={(event) => setRequestAmount(Number(event.target.value))} disabled={busy || !running} className="w-full font-mono" />
              </label>
              <label className="min-w-0">
                <FieldLabel>Site</FieldLabel>
                <select
                  value={activeDomainRoute}
                  onChange={(event) => setDomainRoute(event.target.value)}
                  disabled={busy || !running || atDomainCap}
                  className="h-9 w-36 rounded-md border border-input bg-transparent px-2.5 font-mono text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
                >
                  {routes.map((route) => <option key={route.label} value={route.label}>{route.label}</option>)}
                </select>
              </label>
            </>
          ) : (
            <label className="min-w-0">
              <FieldLabel>Site</FieldLabel>
              <select
                value={activeDomainRoute}
                onChange={(event) => setDomainRoute(event.target.value)}
                disabled={busy || !running || atDomainCap}
                className="h-9 w-36 rounded-md border border-input bg-transparent px-2.5 font-mono text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
              >
                {routes.map((route) => <option key={route.label} value={route.label}>{route.label}</option>)}
              </select>
            </label>
          )}
          <Button size="sm" onClick={() => void attach()} disabled={busy || !running || domain.trim().length < 4 || atDomainCap} className="shrink-0">
            {atDomainCap ? "Limit reached — request more" : "Attach"}
          </Button>
          {atDomainCap ? (
            <Button size="sm" variant="outline" onClick={() => void attach()} disabled={busy || !running} className="shrink-0">
              {requestMoreDomains.isPending ? "Requesting…" : "Request more domains"}
            </Button>
          ) : null}
        </div>
        {atDomainCap && (
          <p className="mt-2 text-xs text-warning">
            You&rsquo;ve reached the {MAX_DOMAINS_PER_INSTANCE}-domain limit per instance. Click &ldquo;Request more domains&rdquo; to ask an admin for an increase.
          </p>
        )}
      </section>

      <Panel className="border-warning/30 bg-warning/5 p-4">
        <p className="text-sm text-foreground">Publish a TCP port only for databases, games, MQTT, or other non-HTTP traffic. Websites use the HTTPS URLs above — they do not need a public host port.</p>
      </Panel>

      <section>
        <h2 className="text-sm font-medium text-foreground">Ports in use on this node</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Published ports are tied to the node IP. Ports shown below are already assigned on
          <span className="font-mono">{instance?.nodeId}</span> and cannot be reused by another instance on the same node.
        </p>
        {nodePorts.length === 0 ? (
          <p className="text-sm text-muted-foreground">No ports in use yet.</p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            {nodePorts.map((port) => (
              <span key={port} className="px-2 py-1 rounded-md border border-border/60 text-xs font-mono text-text-muted bg-muted/50">
                :{port}
              </span>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="text-sm font-medium text-foreground">Publish a TCP port</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Your service listens inside the instance (for example <span className="font-mono">5432</span>). We assign a public host port on the public IP.
        </p>
        <div className="mt-3 flex min-w-0 flex-wrap items-end gap-3">
          <label className="min-w-0">
            <FieldLabel>Container port</FieldLabel>
            <Input type="number" min={1} max={65535} value={containerPort} onChange={(event) => setContainerPort(event.target.value)} disabled={busy || !running || atCap} className="w-36 font-mono" placeholder="8080" />
          </label>
          <Button size="sm" onClick={() => void publish()} disabled={busy || !running || atCap} className="shrink-0">
            {publishPort.isPending ? "Working…" : "Publish port"}
          </Button>
        </div>
        {!running ? <p className="mt-2 text-xs text-muted-foreground">Start the instance before publishing ports.</p> : null}
        {atCap ? <p className="mt-2 text-xs text-warning">Port limit reached (max 10 including SSH).</p> : null}
      </section>

      <section>
        <h2 className="text-sm font-medium text-foreground">Published ports</h2>
        <p className="mt-1 text-sm text-muted-foreground">SSH stays on port {instance.actualSshPort ?? instance.sshPort ?? "—"}. Service ports below are reachable from the internet.</p>
      </section>

      {servicePorts.length === 0 ? (
        <p className="text-sm text-muted-foreground">No app ports published yet.</p>
      ) : (
        <Panel className="overflow-hidden">
          <ul className="divide-y divide-border/60">
            {servicePorts.map((mapping) => {
              const url = host ? `tcp://${host}:${mapping.hostPort}` : `:${mapping.hostPort}`
              return (
                <li key={`${mapping.hostPort}:${mapping.containerPort}`} className="flex min-w-0 flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-1">
                    <CopyField value={url} label="Public URL" />
                    <p className="font-mono text-xs text-muted-foreground">host {mapping.hostPort} → container {mapping.containerPort}</p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => void unpublish(mapping.hostPort)} disabled={busy} className="shrink-0 border-destructive/40 text-destructive hover:bg-destructive/10">Remove</Button>
                </li>
              )
            })}
          </ul>
        </Panel>
      )}

      <section>
        <h2 className="text-sm font-medium text-foreground">Platform network defaults</h2>
        <p className="mt-1 text-sm text-muted-foreground">Documented platform defaults — not editable per-instance firewall rules.</p>
      </section>

      <Panel className="overflow-x-auto">
        <table className="w-full min-w-[600px] text-left text-sm">
          <thead>
            <tr className="border-b border-border/70 text-xs font-medium text-muted-foreground">
              <th className="px-4 py-2.5 font-medium">Protocol</th>
              <th className="px-4 py-2.5 font-medium">Port range</th>
              <th className="px-4 py-2.5 font-medium">Action</th>
              <th className="px-4 py-2.5 font-medium">Notes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            <FirewallRow protocol="TCP" port="22" rule="Allow" note="SSH access (platform default)" />
            <FirewallRow protocol="TCP" port="80 / 443" rule="Allow" note="Node edge — Host routing + Let's Encrypt" />
            <FirewallRow protocol="TCP" port="25" rule="Block" note="Outbound SMTP blocked (anti-spam)" block />
            <FirewallRow protocol="TCP" port="published" rule="Allow" note="Non-HTTP TCP on high host ports" />
          </tbody>
        </table>
      </Panel>
    </div>
  )
}

function FirewallRow({ protocol, port, rule, note, block }: { protocol: string; port: string; rule: string; note: string; block?: boolean }) {
  return (
    <tr className={cn("transition-colors hover:bg-muted/30", block && "bg-destructive/5")}>
      <td className={cn("px-4 py-3 font-mono text-xs", block ? "text-destructive" : "text-foreground")}>{protocol}</td>
      <td className={cn("px-4 py-3 font-mono text-xs", block ? "text-destructive" : "text-foreground")}>{port}</td>
      <td className="px-4 py-3">
        <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium", block ? "bg-destructive/10 text-destructive" : "bg-success/10 text-success")}>{rule}</span>
      </td>
      <td className={cn("px-4 py-3 text-xs", block ? "text-destructive/80" : "text-muted-foreground")}>{note}</td>
    </tr>
  )
}

function formatBytes(n: number | null | undefined) {
  if (n == null || !Number.isFinite(n)) return "—"
  if (n < 1024) return `${n} B`
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`
  return `${(n / 1024 ** 3).toFixed(2)} GB`
}

function BackupsTab({ instance }: { instance: Instance }) {
  const instanceId = instance.id
  const list = useInstanceBackups(instanceId)
  const createBackup = useCreateBackup()
  const deleteBackup = useDeleteBackup()
  const restoreBackup = useRestoreBackup()
  const setAutoBackup = useSetAutoBackup()
  const [restoreId, setRestoreId] = useState<string | null>(null)
  const autoEnabled = Boolean(instance.autoBackupEnabled)

  const create = async () => {
    try {
      await createBackup.mutateAsync(instanceId)
      toast.success("Backup started")
    } catch (error) {
      notifyError(error, "We couldn't start a backup.")
    }
  }

  const toggleAuto = async (next: boolean) => {
    try {
      await setAutoBackup.mutateAsync({ instanceId, enabled: next })
      toast.success(next ? "Weekly auto-backup enabled — ₦1,500/mo" : "Weekly auto-backup disabled")
    } catch (error) {
      notifyError(error, "We couldn't update auto-backup.")
    }
  }

  const remove = async (backupId: string) => {
    try {
      await deleteBackup.mutateAsync({ instanceId, backupId })
      toast.success("Backup deleted")
    } catch (error) {
      notifyError(error, "We couldn't delete that backup.")
    }
  }

  const confirmRestore = async () => {
    if (!restoreId) return
    const backupId = restoreId
    setRestoreId(null)
    try {
      await restoreBackup.mutateAsync({ instanceId, backupId })
      toast.success("Restore started — the cluster will reboot into this backup")
    } catch (error) {
      notifyError(error, "We couldn't restore that backup.")
    }
  }

  const rows = list.data ?? []
  const manualCount = rows.filter(
    (b) => b.trigger !== "auto" && (b.status === "READY" || b.status === "FAILED"),
  ).length
  const atLimit = manualCount >= 3
  const busy =
    createBackup.isPending ||
    restoreBackup.isPending ||
    rows.some((b) => ["PENDING", "RUNNING", "UPLOADING"].includes(b.status))

  return (
    <div className="space-y-4">
      <Panel className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-medium text-foreground">
              {autoEnabled ? "Weekly auto-backup on" : "Weekly auto-backup"}
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              ₦1,500/mo. We take one full-disk backup every week and keep the latest only.
              Manual backups (up to 3) stay separate.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant={autoEnabled ? "outline" : "default"}
            disabled={setAutoBackup.isPending}
            onClick={() => void toggleAuto(!autoEnabled)}
          >
            {setAutoBackup.isPending ? "Saving…" : autoEnabled ? "Disable" : "Enable"}
          </Button>
        </div>
      </Panel>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-medium text-foreground">Backups</h2>
        <Button type="button" onClick={() => void create()} disabled={busy}>
          {createBackup.isPending ? "Starting…" : atLimit ? "Create backup (replaces oldest)" : "Create backup"}
        </Button>
      </div>

      {list.isPending ? (
        <Skeleton className="h-32 w-full" />
      ) : rows.length === 0 ? (
        <Panel className="max-w-xl py-8 text-center">
          <div className="mx-auto mb-4 flex size-10 items-center justify-center rounded-lg border border-border/70 bg-muted text-muted-foreground">
            <Icon name="archive" size="md" />
          </div>
          <h3 className="text-sm font-medium text-foreground">No backups yet</h3>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
            Up to 3 manual backups. Restore puts that snapshot back on this cluster.
          </p>
        </Panel>
      ) : (
        <Panel className="overflow-hidden p-0">
          <table className="w-full min-w-0 text-left text-sm">
            <thead className="border-b border-border/60 bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Created</th>
                <th className="px-4 py-2.5 font-medium">Type</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Size</th>
                <th className="px-4 py-2.5 font-medium">Checksum</th>
                <th className="px-4 py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {rows.map((b) => (
                <tr key={b.id} className="align-middle">
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {b.createdAt ? new Date(b.createdAt).toLocaleString() : "—"}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {b.trigger === "auto" ? "Auto" : "Manual"}
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-xs font-medium uppercase tracking-wide">{b.status}</span>
                    {b.errorMessage ? (
                      <p className="mt-1 max-w-xs truncate text-xs text-destructive" title={b.errorMessage}>
                        {b.errorMessage}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{formatBytes(b.bytes)}</td>
                  <td className="max-w-[10rem] truncate px-4 py-3 font-mono text-xs text-muted-foreground" title={b.sha256 ?? undefined}>
                    {b.sha256 ? b.sha256.slice(0, 12) : "—"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-2">
                      {b.status === "READY" ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          onClick={() => setRestoreId(b.id)}
                        >
                          Restore
                        </Button>
                      ) : null}
                      {b.status === "READY" || b.status === "FAILED" ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={deleteBackup.isPending || busy}
                          onClick={() => void remove(b.id)}
                        >
                          Delete
                        </Button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}

      <ConfirmDialog
        open={restoreId !== null}
        title="Restore this backup?"
        body="The cluster will be replaced with this snapshot. Current disk state that is not in a backup will be lost."
        confirmLabel="Restore"
        destructive
        onClose={() => setRestoreId(null)}
        onConfirm={() => void confirmRestore()}
      />
    </div>
  )
}

function SettingsTab({ instance, onRequestRebuild, onRequestDestroy }: { instance: Instance; onRequestRebuild: () => void; onRequestDestroy: () => void }) {
  const updateInstance = useUpdateInstance()
  const [name, setName] = useState(instance.hostname ?? "")
  const valid = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(name.trim()) && name.trim().length >= 3 && name.trim().length <= 24
  const autoRenew = Boolean(instance.autoRenew)

  const rename = async () => {
    try {
      await updateInstance.mutateAsync({ id: instance.id, hostname: name.trim() })
      toast.success(`Renamed to ${name.trim()}. The default site is now ${name.trim()}.nairacloud.xyz.`)
    } catch (error) {
      notifyError(error, "We couldn't rename this instance.")
    }
  }

  const toggleAutoRenew = async () => {
    try {
      await updateInstance.mutateAsync({ id: instance.id, autoRenew: !autoRenew })
      toast.success(!autoRenew ? "Auto-renew enabled" : "Auto-renew disabled")
    } catch (error) {
      notifyError(error, "We couldn't update auto-renew.")
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <section>
        <h2 className="mb-3 text-sm font-medium text-foreground">Cluster</h2>
        <Panel className="space-y-2 p-4">
          <p className="text-sm text-muted-foreground">Main site: <span className="font-mono text-foreground">{instance.websiteUrl || `https://${instance.hostname}.nairacloud.xyz`}</span></p>
          <p className="text-sm text-muted-foreground">Plan: <span className="font-mono text-foreground">{instance.plan?.name ?? "—"}</span></p>
          {instance.installedApp ? (
            <p className="text-sm text-muted-foreground">
              App ({instance.installedApp.name || instance.installedApp.slug}) id <span className="font-mono text-brand-ink">{instance.installedApp.installId || instance.installedApp.routeLabel}</span>
              {instance.appUrl ? <> → <span className="font-mono text-foreground">{instance.appUrl}</span></> : null}
            </p>
          ) : null}
        </Panel>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-medium text-foreground">Rename cluster</h2>
        <Panel className="p-4">
          <label htmlFor="rename" className="mb-2 block text-sm text-muted-foreground">Instance hostname</label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="flex h-9 flex-1 items-center rounded-md border border-input bg-transparent px-3 focus-within:border-ring">
              <input id="rename" value={name} onChange={(event) => setName(event.target.value.toLowerCase())} spellCheck={false} className="w-full bg-transparent font-mono text-sm text-foreground outline-none" />
              <span className="font-mono text-xs text-muted-foreground">.nairacloud.xyz</span>
            </div>
            <Button size="sm" onClick={() => void rename()} disabled={!valid || name.trim() === instance.hostname || updateInstance.isPending}>
              Save changes
            </Button>
          </div>
        </Panel>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-medium text-foreground">Billing & renewal</h2>
        <Panel className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-sm font-medium text-foreground">Auto-renew subscription</h3>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">Auto-renewal via Paystack to prevent the instance from pausing.</p>
            <p className="mt-2 text-xs text-muted-foreground">Next billing: <span className="font-mono text-foreground">{formatDate(instance.subscription?.nextBillingDate)}</span></p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={autoRenew}
            disabled={updateInstance.isPending}
            onClick={() => void toggleAutoRenew()}
            className={cn("relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50", autoRenew ? "bg-brand" : "bg-border")}
          >
            <span aria-hidden="true" className={cn("pointer-events-none inline-block size-5 transform rounded-full bg-background shadow ring-0 transition duration-200 ease-in-out", autoRenew ? "translate-x-5" : "translate-x-0")} />
          </button>
        </Panel>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-medium text-destructive">Danger zone</h2>
        <div className="rounded-xl border border-destructive/30 bg-destructive/5">
          <div className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-sm font-medium text-foreground">Rebuild OS</h3>
              <p className="mt-1 text-sm text-muted-foreground">Reinstall the operating system. <strong className="text-destructive">Disk data will be permanently destroyed.</strong></p>
            </div>
            <Button variant="outline" size="sm" onClick={onRequestRebuild} className="shrink-0 border-destructive/40 text-destructive hover:bg-destructive/10">Rebuild…</Button>
          </div>
          <div className="border-t border-destructive/20" />
          <div className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-sm font-medium text-destructive">Destroy instance</h3>
              <p className="mt-1 text-sm text-muted-foreground">Permanently delete the instance and all its data. <strong className="text-destructive">This cannot be undone.</strong></p>
            </div>
            <Button variant="danger" size="sm" onClick={onRequestDestroy} className="shrink-0">Destroy…</Button>
          </div>
        </div>
      </section>
    </div>
  )
}
