"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useForm, Controller } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Page, PageHeader } from "@/components/app-shell/page"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useCheckCapacity, useCreateInstance, type CreateInstanceInput } from "@/features/instances/instances"
import { useCheckout } from "@/features/billing/billing"
import { ApiError } from "@/lib/api-client"
import { notifyError } from "@/lib/notify-error"
import { usePlans, type Plan } from "@/features/plans/plans"
import { useProvisioningNotice, provisioningPausedMessage } from "@/features/settings/public-settings"
import { useSshKeys, type SshKey, useCreateSshKey } from "@/features/ssh-keys/ssh-keys"
import { ngn } from "@/lib/plans"
import { Icon } from "@/components/shared/icon"
import { cn } from "@/lib/utils"

const IMAGES = [
  { value: "ubuntu-24.04", label: "Ubuntu 24.04", icon: "server", desc: "LTS release, recommended" },
  { value: "ubuntu-22.04", label: "Ubuntu 22.04", icon: "server", desc: "Stable LTS" },
  { value: "debian-12", label: "Debian 12", icon: "server", desc: "Rock solid" },
  { value: "almalinux-9", label: "AlmaLinux 9", icon: "server", desc: "RHEL-compatible" },
] as const

const addSshKeySchema = z.object({
  name: z.string().min(1, "Enter a name"),
  publicKey: z.string().min(1, "Paste your public key"),
})

const createInstanceSchema = z.object({
  planId: z.string().min(1, "Select a plan"),
  hostname: z
    .string()
    .min(3, "Hostname must be at least 3 characters")
    .max(32, "Hostname must be at most 32 characters")
    .regex(/^[a-z0-9]([a-z0-9-]{0,30}[a-z0-9])?$/, "Use lowercase letters, numbers, and dashes"),
  image: z.enum(["ubuntu-22.04", "ubuntu-24.04", "debian-12", "almalinux-9", "wordpress"]),
  imageType: z.enum(["os", "app"]),
  region: z.string().default("Nigeria"),
  authMethod: z.enum(["ssh-key", "password"]),
  rootPassword: z.string().optional(),
  sshKeyId: z.string().optional(),
  payWith: z.literal("checkout"),
})

export default function NewInstancePage() {
  const router = useRouter()
  const createInstance = useCreateInstance()
  const checkCapacity = useCheckCapacity()
  const startCheckout = useCheckout()
  const addSshKey = useCreateSshKey()
  const { data: plans = [] } = usePlans()
  const { data: sshKeys = [] } = useSshKeys()
  const { paused } = useProvisioningNotice()

  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null)
  const [selectedImage, setSelectedImage] = useState("ubuntu-24.04")
  const [selectedSshKeyId, setSelectedSshKeyId] = useState<string | null>(null)
  const [dockerFilter, setDockerFilter] = useState<"all" | "docker" | "no-docker">("all")
  const [authMethod, setAuthMethod] = useState<"ssh-key" | "password">("ssh-key")
  const [addKeyOpen, setAddKeyOpen] = useState(false)
  const [capacityPrompt, setCapacityPrompt] = useState<{
    message: string
    payload: CreateInstanceInput
  } | null>(null)

  const addKeyForm = useForm<z.infer<typeof addSshKeySchema>>({
    resolver: zodResolver(addSshKeySchema),
    defaultValues: { name: "", publicKey: "" },
  })

  const form = useForm<z.infer<typeof createInstanceSchema>>({
    resolver: zodResolver(createInstanceSchema) as any,
    defaultValues: {
      planId: "",
      hostname: "",
      image: "ubuntu-24.04",
      imageType: "os",
      region: "Nigeria",
      authMethod: "ssh-key",
      rootPassword: undefined,
      sshKeyId: undefined,
      payWith: "checkout",
    },
  })

  const selectedPlan = plans.find((p: Plan) => p.id === selectedPlanId)
  const imageType = selectedImage === "wordpress" ? "app" : "os"
  const hostname = form.watch("hostname")

  const supportsDocker = (p: Plan) => p.capSet === "docker" || p.capSet === "full"
  const filteredPlans = plans.filter((p: Plan) => {
    if (dockerFilter === "docker") return supportsDocker(p)
    if (dockerFilter === "no-docker") return !supportsDocker(p)
    return true
  })
  const dedicatedPlans = filteredPlans.filter((p: Plan) => p.dedicated)

  if (selectedPlanId) {
    const plan = filteredPlans.find((p) => p.id === selectedPlanId)
    // Docker-capable plans are not orderable until the dedicated pool has
    // enough compute, so clear a stale selection if one slips through.
    if (!plan || supportsDocker(plan)) setSelectedPlanId(null)
  }

  const isSshKey = authMethod === "ssh-key"
  const sshKeySelected = selectedSshKeyId !== null

  const syncFormSelection = (patch: Partial<z.infer<typeof createInstanceSchema>>) => {
    for (const [key, value] of Object.entries(patch)) {
      form.setValue(key as keyof z.infer<typeof createInstanceSchema>, value as never, {
        shouldValidate: true,
        shouldDirty: true,
      })
    }
  }

  const buildPayload = (
    values: z.infer<typeof createInstanceSchema>,
    queueIfUnavailable = false,
  ): CreateInstanceInput => {
    // Omit null/empty optionals — Nest forbidNonWhitelisted + IsString reject `null`.
    const hostname = (values.hostname ?? "").trim().toLowerCase()
    if (!hostname) {
      throw new Error("Hostname is required")
    }
    return {
      planId: selectedPlanId ?? values.planId,
      hostname,
      image: (selectedImage as CreateInstanceInput["image"]) || values.image,
      imageType,
      authMethod,
      payWith: "checkout",
      region: values.region || "Nigeria",
      ...(isSshKey && selectedSshKeyId ? { sshKeyId: selectedSshKeyId } : {}),
      ...(!isSshKey && values.rootPassword ? { rootPassword: values.rootPassword } : {}),
      ...(queueIfUnavailable ? { queueIfUnavailable: true } : {}),
    }
  }

  const submitInstance = async (payload: CreateInstanceInput) => {
    // Check compute before anything else so checkout never starts on a full
    // (or unreachable) fleet. The create endpoint repeats this guard.
    if (!payload.queueIfUnavailable) {
      try {
        const capacity = await checkCapacity.mutateAsync({
          planId: payload.planId,
          image: payload.image,
        })
        if (!capacity.available) {
          setCapacityPrompt({ message: capacity.message, payload })
          return
        }
      } catch (err) {
        // An older API build may not expose the pre-flight route yet. The
        // create endpoint repeats this check, so fall through instead of
        // blocking the customer.
        const missingRoute =
          err instanceof ApiError && (err.status === 404 || err.status === 405)
        if (!missingRoute) {
          notifyError(err, "We couldn't check server capacity. Please try again.")
          return
        }
      }
    }

    try {
      const created = await createInstance.mutateAsync(payload)
      if (created.next.action === "checkout" && created.next.instanceId) {
        try {
          const checkout = await startCheckout.mutateAsync({ instanceId: created.next.instanceId })
          toast.success("Redirecting to secure checkout…")
          window.location.assign(checkout.authorization_url)
        } catch (err) {
          notifyError(err, "We couldn't start payment. Your instance is saved — retry from the dashboard.")
          router.push(`/dashboard/instances/${created.instance.id}`)
        }
        return
      }
      toast.success(created.next.message || "Instance creation started")
      router.push(`/dashboard/instances/${created.instance.id}`)
    } catch (err) {
      // The fleet is full. Ask the customer whether they want to pay now and
      // queue, or wait until capacity is available before buying.
      if (err instanceof ApiError && err.code === "CAPACITY_UNAVAILABLE") {
        setCapacityPrompt({ message: err.message, payload })
      }
      // Other errors are toasted by the mutation's onError handler.
    }
  }

  const onSubmit = async (values: z.infer<typeof createInstanceSchema>) => {
    // Defensive check: zodResolver should validate, but guard against undefined
    // hostname slipping through (e.g. resolver not wired due to type cast).
    if (!values.hostname || values.hostname.trim().length < 3) {
      toast.error("Please enter a valid hostname (at least 3 characters)")
      return
    }
    await submitInstance(buildPayload(values))
  }

  const continueWithPayment = async () => {
    if (!capacityPrompt) return
    const payload = { ...capacityPrompt.payload, queueIfUnavailable: true }
    setCapacityPrompt(null)
    await submitInstance(payload)
  }

  const onAddKeySubmit = async (values: z.infer<typeof addSshKeySchema>) => {
    try {
      const key = await addSshKey.mutateAsync(values)
      setAddKeyOpen(false)
      addKeyForm.reset()
      setSelectedSshKeyId(key.id)
      syncFormSelection({ sshKeyId: key.id, authMethod: "ssh-key" })
      toast.success("SSH key added")
    } catch {
      // error toast handled by sonner toast in mutation or fallback
    }
  }

  const canCreate =
    !paused &&
    Boolean(selectedPlanId) &&
    !(isSshKey && !sshKeySelected) &&
    !createInstance.isPending &&
    !checkCapacity.isPending &&
    !startCheckout.isPending

  return (
    <Page width="wide" className="pb-28 lg:pb-8">
      <PageHeader title="Create instance" description="Launch a new virtual private server." />
      {paused && (
        <div className="rounded-xl border border-warning/35 bg-warning/[0.07] px-4 py-3 mb-6">
          <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-warning/10 text-warning">
            <Icon name="clock" size="sm" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">Instance provisioning is paused</p>
            <p className="text-xs leading-relaxed text-muted-foreground mt-0.5">
              {provisioningPausedMessage}
            </p>
          </div>
        </div>
      )}
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="grid gap-6 md:gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,20rem)] lg:items-start lg:gap-10 xl:gap-14"
      >
        <div className="order-2 flex min-w-0 flex-col gap-6 lg:order-1">
          {/* ── Hostname ───────────────────────────────────────── */}
        <div className="flex flex-col gap-2">
          <label className="text-sm font-medium text-text">Hostname</label>
          <Controller
            control={form.control}
            name="hostname"
            render={({ field }) => (
              <Input {...field} placeholder="web-01" className="max-w-xl" />
            )}
          />
          {form.formState.errors.hostname && (
            <span className="text-xs text-destructive">{form.formState.errors.hostname.message}</span>
          )}
        </div>

        {/* ── Auth method ────────────────────────────────────── */}
        <div className="flex flex-col gap-3">
          <label className="text-sm font-medium text-text">Authentication</label>
          <div className="grid gap-3 sm:grid-cols-2">
            <Card
              onClick={() => {
                setAuthMethod("ssh-key")
                syncFormSelection({ authMethod: "ssh-key" })
              }}
              className={cn(
                "cursor-pointer transition-colors",
                isSshKey
                  ? "ring-2 ring-brand border-brand bg-card/50"
                  : "border-border-subtle hover:border-border/60 hover:bg-surface/50",
              )}
            >
              <CardContent className="flex items-center gap-3 p-3.5 sm:p-4">
                <Icon name="key-round" size="sm" className="shrink-0 text-text-muted" />
                <div className="min-w-0 flex flex-col gap-0.5">
                  <span className="text-sm font-medium text-text">SSH key</span>
                  <span className="text-xs text-text-muted">Connect with your SSH key</span>
                </div>
              </CardContent>
            </Card>
            <Card
              onClick={() => {
                setAuthMethod("password")
                syncFormSelection({ authMethod: "password", sshKeyId: undefined })
              }}
              className={cn(
                "cursor-pointer transition-colors",
                !isSshKey
                  ? "ring-2 ring-brand border-brand bg-card/50"
                  : "border-border-subtle hover:border-border/60 hover:bg-surface/50",
              )}
            >
              <CardContent className="flex items-center gap-3 p-3.5 sm:p-4">
                <Icon name="shield" size="sm" className="shrink-0 text-text-muted" />
                <div className="min-w-0 flex flex-col gap-0.5">
                  <span className="text-sm font-medium text-text">Root password</span>
                  <span className="text-xs text-text-muted">Set or generate a root password</span>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* ── Plan cards ─────────────────────────────────────── */}
        <div className="flex flex-col gap-3">
          {dedicatedPlans.length > 0 && (
            <div className="rounded-xl border border-warning/35 bg-warning/[0.07] px-4 py-3 mb-6">
              <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-warning/10 text-warning">
                <Icon name="clock" size="sm" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-warning">Dedicated nodes are not available yet</p>
                <p className="text-xs leading-relaxed text-warning">
                  Our dedicated server fleet is still being set up. We&rsquo;re working on it — check back soon for
                  dedicated node availability. Shared cluster plans are available to use now.
                </p>
              </div>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-wrap items-baseline gap-2">
              <label className="text-sm font-medium text-text">Plan</label>
              {selectedPlan && (
                <span className="text-xs text-text-muted">
                  {selectedPlan.cpu} vCPU · {selectedPlan.ramMb} MB · {selectedPlan.storageGb} GB
                </span>
              )}
            </div>
            <Select
              value={dockerFilter}
              onValueChange={(value: string | null) => setDockerFilter(value as "all" | "docker" | "no-docker")}
            >
              <SelectTrigger className="h-9 w-full sm:w-40" aria-label="Docker support filter">
                <SelectValue placeholder="All plans" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All plans</SelectItem>
                <SelectItem value="docker">Docker</SelectItem>
                <SelectItem value="no-docker">No Docker</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid auto-rows-fr gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {filteredPlans.map((p: Plan) => {
              const docker = p.capSet === "docker" || p.capSet === "full"
              const dockerLabel = !p.capSet || p.capSet === "minimal" ? "No Docker" : p.capSet === "docker" ? "Docker" : "Docker (Full)"
              const selected = selectedPlanId === p.id
              // Docker-capable plans need the dedicated node pool, which does
              // not have enough compute yet. Keep the card visible so customers
              // can see what is coming, but do not let them order it.
              const capacityPending = docker
              return (
                <Card
                  key={p.id}
                  onClick={() => {
                    if (capacityPending) return
                    setSelectedPlanId(p.id)
                    syncFormSelection({ planId: p.id })
                  }}
                  aria-disabled={capacityPending}
                  className={cn(
                    "h-full transition-colors",
                    capacityPending
                      ? "cursor-not-allowed opacity-75"
                      : "cursor-pointer",
                    selected
                      ? "ring-2 ring-brand border-brand bg-card/50"
                      : "border-border-subtle hover:border-border/60 hover:bg-surface/50",
                  )}
                >
                  <CardContent className="flex h-full flex-col gap-3 p-3.5 sm:p-4">
                    <div className="flex min-w-0 items-start justify-between gap-2">
                      <CardTitle className="min-w-0 truncate text-sm font-medium text-text" title={p.name}>
                        {p.name}
                      </CardTitle>
                      {!p.dedicated && (
                        <span className="shrink-0 text-sm font-medium tabular-nums text-text">
                          {ngn(p.priceNgn)}
                          <span className="text-xs font-normal text-text-muted">/mo</span>
                        </span>
                      )}
                    </div>
                    <div className="grid gap-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-text-muted">CPU</span>
                        <span className="tabular-nums text-text">{p.cpu} vCPU</span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-text-muted">RAM</span>
                        <span className="tabular-nums text-text">{p.ramMb} MB</span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-text-muted">Storage</span>
                        <span className="tabular-nums text-text">{p.storageGb} GB</span>
                      </div>
                    </div>
                    {capacityPending && (
                      <div
                        role="note"
                        className="flex items-start gap-1.5 rounded-lg border border-warning/30 bg-warning/[0.06] px-2.5 py-2 text-[11px] leading-relaxed text-warning"
                      >
                        <Icon name="clock" size="xs" className="mt-0.5 shrink-0" />
                        <span>
                          Docker capacity is being expanded. This plan isn&rsquo;t available to order
                          yet &mdash; coming soon.
                        </span>
                      </div>
                    )}
                    <div className="mt-auto pt-1">
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium",
                          docker ? "bg-success/10 text-success" : "bg-surface text-text-muted",
                        )}
                      >
                        {dockerLabel}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
          {!selectedPlanId && (
            <span className="text-xs text-destructive">Select a plan</span>
          )}
        </div>

        {/* ── Image cards ────────────────────────────────────── */}
        <div className="flex flex-col gap-3">
          <label className="text-sm font-medium text-text">Image</label>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {IMAGES.map((img) => {
              const selected = selectedImage === img.value
              return (
                <Card
                  key={img.value}
                  onClick={() => {
                    setSelectedImage(img.value)
                    syncFormSelection({
                      image: img.value as z.infer<typeof createInstanceSchema>["image"],
                      imageType: img.value === "wordpress" ? "app" : "os",
                    })
                  }}
                  className={cn(
                    "cursor-pointer transition-colors",
                    selected
                      ? "ring-2 ring-brand border-brand bg-card/50"
                      : "border-border-subtle hover:border-border/60 hover:bg-surface/50",
                  )}
                >
                  <CardContent className="flex items-center gap-3 p-3.5 sm:p-4">
                    <Icon name={img.icon} size="sm" className="shrink-0 text-text-muted" />
                    <div className="min-w-0 flex flex-col gap-0.5">
                      <span className="truncate text-sm font-medium text-text">{img.label}</span>
                      <span className="truncate text-xs text-text-muted">{img.desc}</span>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </div>

        {/* ── SSH key or password ────────────────────────────── */}
        {isSshKey ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <label className="text-sm font-medium text-text">SSH key</label>
              <button
                type="button"
                onClick={() => setAddKeyOpen(true)}
                className="text-xs font-medium text-brand hover:underline"
              >
                Add key
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {sshKeys.map((key: SshKey) => {
                const selected = selectedSshKeyId === key.id
                return (
                  <Card
                    key={key.id}
                    onClick={() => {
                      setSelectedSshKeyId(key.id)
                      syncFormSelection({ sshKeyId: key.id })
                    }}
                    className={cn(
                      "min-w-0 cursor-pointer transition-colors",
                      selected
                        ? "ring-2 ring-brand border-brand bg-card/50"
                        : "border-border-subtle hover:border-border/60 hover:bg-surface/50",
                    )}
                  >
                    <CardContent className="flex items-center gap-3 p-3.5 sm:p-4">
                      <Icon name="key-round" size="sm" className="shrink-0 text-text-muted" />
                      <div className="min-w-0 flex flex-col gap-0.5">
                        <span className="truncate text-sm font-medium text-text" title={key.name}>
                          {key.name}
                        </span>
                        <span className="truncate font-mono text-[11px] text-text-muted" title={key.fingerprint}>
                          {key.fingerprint}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
              {!sshKeys.length && (
                <Card
                  className="cursor-pointer border-dashed transition-colors hover:border-border/60 hover:bg-surface/50 sm:col-span-2"
                  onClick={() => setAddKeyOpen(true)}
                >
                  <CardContent className="flex items-center gap-3 p-3.5 sm:p-4">
                    <Icon name="plus" size="sm" className="shrink-0 text-text-muted" />
                    <div className="min-w-0 flex flex-col gap-0.5">
                      <span className="text-sm font-medium text-text">Add SSH key</span>
                      <span className="text-xs text-text-muted">Required for SSH key authentication</span>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
            {!sshKeys.length && !addKeyOpen && (
              <span className="text-xs text-destructive">
                No SSH keys found. Add a key, or switch to root password auth.
              </span>
            )}
            {sshKeys.length > 0 && !sshKeySelected && (
              <span className="text-xs text-destructive">Select an SSH key</span>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-text">Root password</label>
            <Input
              {...form.register("rootPassword")}
              type="password"
              placeholder="Leave blank to generate a strong password"
              className="w-full"
            />
            <span className="text-xs text-text-muted">
              Leave blank and we’ll generate a strong root password for you. It will be emailed after provisioning.
            </span>
            {form.formState.errors.rootPassword && (
              <span className="text-xs text-destructive">{form.formState.errors.rootPassword.message}</span>
            )}
          </div>
        )}

        {/* ── Pay with ───────────────────────────────────────── */}
        <div className="flex flex-col gap-2">
          <label className="text-sm font-medium text-text">Pay with</label>
          <Card className="cursor-default select-none">
            <CardContent className="flex items-start gap-3 p-3.5 sm:p-4">
              <Icon name="zap" size="sm" className="mt-0.5 shrink-0 text-text-muted" />
              <div className="min-w-0 flex flex-col gap-0.5">
                <span className="text-sm font-medium text-text">Paystack checkout</span>
                <span className="text-xs text-text-muted">
                  Instances are provisioned after a successful Paystack checkout.
                </span>
              </div>
            </CardContent>
          </Card>
        </div>

      </div>

      <aside className="order-1 w-full self-start lg:order-2 lg:sticky lg:top-[max(1rem,calc(50vh-11rem))]">
        <Card className="hidden w-full border-brand/20 shadow-sm lg:block">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium">
              <Icon name="list" size="sm" /> Order summary
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 pt-0">
            {!selectedPlan ? (
              <p className="text-sm text-text-muted">
                Select a plan on the left. Your order summary stays here as you configure the instance.
              </p>
            ) : (
              <div className="space-y-2 text-sm">
                <div className="flex min-w-0 justify-between gap-3 text-text-muted">
                  <span className="shrink-0">Plan</span>
                  <span className="min-w-0 truncate text-right text-text" title={selectedPlan.name}>
                    {selectedPlan.name}
                  </span>
                </div>
                <div className="flex min-w-0 justify-between gap-3 text-text-muted">
                  <span className="shrink-0">Resources</span>
                  <span className="min-w-0 truncate text-right text-text tabular-nums">
                    {selectedPlan.cpu} vCPU · {selectedPlan.ramMb} MB · {selectedPlan.storageGb} GB
                  </span>
                </div>
                <div className="flex min-w-0 justify-between gap-3 text-text-muted">
                  <span className="shrink-0">Docker</span>
                  <span className="min-w-0 truncate text-right text-text">
                    {selectedPlan.capSet === "full"
                      ? "Docker (Full)"
                      : selectedPlan.capSet === "docker"
                        ? "Docker"
                        : "No Docker"}
                  </span>
                </div>
                <div className="flex min-w-0 justify-between gap-3 text-text-muted">
                  <span className="shrink-0">Image</span>
                  <span className="min-w-0 truncate text-right text-text">
                    {IMAGES.find((i) => i.value === selectedImage)?.label ?? selectedImage}
                  </span>
                </div>
                <div className="flex min-w-0 justify-between gap-3 text-text-muted">
                  <span className="shrink-0">Hostname</span>
                  <span className="min-w-0 truncate text-right font-mono text-xs text-text" title={hostname || undefined}>
                    {hostname || "—"}
                  </span>
                </div>
                <div className="flex min-w-0 justify-between gap-3 text-text-muted">
                  <span className="shrink-0">Authentication</span>
                  <span className="min-w-0 truncate text-right text-text">
                    {isSshKey ? (sshKeySelected ? "SSH key" : "No SSH key") : "Root password"}
                  </span>
                </div>
                <div className="mt-1 flex justify-between border-t border-border pt-2">
                  <span className="font-medium text-text">Monthly</span>
                  {!selectedPlan.dedicated && (
                    <span className="font-medium tabular-nums text-text">{ngn(selectedPlan.priceNgn)}/mo</span>
                  )}
                </div>
                {selectedPlan.priceNgn === 0 && !selectedPlan.dedicated && (
                  <div className="flex justify-between text-xs text-success">
                    <span>Free plan</span>
                    <span>No checkout required</span>
                  </div>
                )}
              </div>
            )}

            <Button type="submit" disabled={!canCreate} className="w-full">
              {checkCapacity.isPending ? "Checking capacity…" : createInstance.isPending ? "Creating…" : "Create instance"}
            </Button>
          </CardContent>
        </Card>

        {/* Mobile compact summary — always visible above the form */}
        <Card className="w-full border-brand/20 lg:hidden">
          <CardContent className="flex items-center justify-between gap-3 p-3.5">
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-wide text-text-muted">Order summary</p>
              <p className="mt-0.5 truncate text-sm font-medium text-text">
                {selectedPlan ? selectedPlan.name : "Choose a plan"}
              </p>
              <p className="truncate text-xs text-text-muted">
                {IMAGES.find((i) => i.value === selectedImage)?.label ?? selectedImage}
                {hostname ? ` · ${hostname}` : ""}
              </p>
            </div>
            <div className="shrink-0 text-right">
              {selectedPlan && !selectedPlan.dedicated && (
                <p className="text-sm font-medium tabular-nums text-text">
                  {selectedPlan ? `${ngn(selectedPlan.priceNgn)}/mo` : "—"}
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      </aside>

        {/* Mobile sticky create bar */}
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border-secondary bg-background/95 p-3 backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-6xl items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-text">
                {selectedPlan ? selectedPlan.name : "Select a plan to continue"}
              </p>
              <p className="truncate text-xs text-text-muted">
                {selectedPlan && !selectedPlan.dedicated
                  ? `${ngn(selectedPlan.priceNgn)}/mo · Paystack checkout`
                  : selectedPlan
                  ? "Contact us for pricing"
                  : "Order summary updates as you choose"}
              </p>
            </div>
            <Button type="submit" disabled={!canCreate} className="shrink-0">
              {checkCapacity.isPending ? "Checking…" : createInstance.isPending ? "Creating…" : "Create"}
            </Button>
          </div>
        </div>
      </form>

      <Dialog
        open={capacityPrompt !== null}
        onOpenChange={(open) => {
          if (!open && !createInstance.isPending) setCapacityPrompt(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>We are setting up more servers</DialogTitle>
            <DialogDescription>
              {capacityPrompt?.message ??
                "We don't have enough compute for this plan at the moment. You can pay now and we'll start your instance automatically as soon as a slot frees up, or wait and buy later."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col-reverse gap-2 pt-4 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCapacityPrompt(null)}
              disabled={createInstance.isPending}
            >
              Wait for capacity
            </Button>
            {selectedPlan?.priceNgn && !selectedPlan.dedicated ? (
              <Button type="button" onClick={() => void continueWithPayment()} disabled={createInstance.isPending}>
                {createInstance.isPending ? "Starting checkout…" : "Pay and queue instance"}
              </Button>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={addKeyOpen} onOpenChange={setAddKeyOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add SSH key</DialogTitle>
            <DialogDescription>Paste your public SSH key to connect to instances.</DialogDescription>
          </DialogHeader>
          <form onSubmit={addKeyForm.handleSubmit(onAddKeySubmit)} className="grid gap-4 pt-4">
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-text">Name</label>
                <Input {...addKeyForm.register("name")} placeholder="My laptop key" />
                {addKeyForm.formState.errors.name && (
                  <span className="text-xs text-destructive">{addKeyForm.formState.errors.name.message}</span>
                )}
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-text">Public key</label>
              <Input
                {...addKeyForm.register("publicKey")}
                placeholder="ssh-ed25519 AAAAC3NzaC1lZDI1NTE5..."
              />
              {addKeyForm.formState.errors.publicKey && (
                <span className="text-xs text-destructive">{addKeyForm.formState.errors.publicKey.message}</span>
              )}
            </div>
            <Button type="submit" disabled={addSshKey.isPending} className="w-full">
              {addSshKey.isPending ? "Adding…" : "Add key"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </Page>
  )
}
