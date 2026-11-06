"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Page, PageHeader } from "@/components/app-shell/page"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useCreateInstance } from "@/features/instances/instances"
import { usePlans, type Plan } from "@/features/plans/plans"
import { useSshKeys, type SshKey } from "@/features/ssh-keys/ssh-keys"
import { Icon } from "@/components/shared/icon"
import { cn } from "@/lib/utils"

const IMAGES = [
  { value: "ubuntu-24.04", label: "Ubuntu 24.04", icon: "server", desc: "LTS release, recommended" },
  { value: "ubuntu-22.04", label: "Ubuntu 22.04", icon: "server", desc: "Stable LTS" },
  { value: "debian-12", label: "Debian 12", icon: "server", desc: "Rock solid" },
  { value: "almalinux-9", label: "AlmaLinux 9", icon: "server", desc: "RHEL-compatible" },
  { value: "wordpress", label: "WordPress", icon: "database", desc: "Pre-installed app image" },
] as const

const createInstanceSchema = z.object({
  planId: z.string().min(1, "Select a plan"),
  hostname: z.string().min(1, "Enter a hostname"),
  image: z.enum(["ubuntu-22.04", "ubuntu-24.04", "debian-12", "almalinux-9", "wordpress"]),
  imageType: z.enum(["os", "app"]),
  region: z.string().default("Nigeria"),
  authMethod: z.enum(["ssh-key", "password"]),
  rootPassword: z.string().optional(),
  sshKeyId: z.string().nullable().optional(),
  payWith: z.literal("checkout"),
})

export default function NewInstancePage() {
  const router = useRouter()
  const createInstance = useCreateInstance()
  const { data: plans = [] } = usePlans()
  const { data: sshKeys = [] } = useSshKeys()

  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null)
  const [selectedImage, setSelectedImage] = useState("ubuntu-24.04")
  const [selectedSshKeyId, setSelectedSshKeyId] = useState<string | null>(null)
  const [authMethod, setAuthMethod] = useState<"ssh-key" | "password">("ssh-key")

  const form = useForm<z.infer<typeof createInstanceSchema>>({
    resolver: zodResolver(createInstanceSchema),
    defaultValues: {
      planId: "",
      hostname: "",
      image: "ubuntu-24.04",
      imageType: "os",
      region: "Nigeria",
      authMethod: "ssh-key",
      rootPassword: undefined,
      sshKeyId: null,
      payWith: "checkout",
    },
  })

  const selectedPlan = plans.find((p: Plan) => p.id === selectedPlanId)
  const imageType = selectedImage === "wordpress" ? "app" : "os"

  const isSshKey = authMethod === "ssh-key"
  const sshKeySelected = selectedSshKeyId !== null

  const onSubmit = async (values: z.infer<typeof createInstanceSchema>) => {
    try {
      await createInstance.mutateAsync(values)
      toast.success("Instance creation started")
      router.push("/dashboard/instances")
    } catch {
      // error toast handled by mutation
    }
  }

  return (
    <Page width="wide">
      <PageHeader title="Create instance" description="Launch a new virtual private server." />
      <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-6 max-w-4xl">
        {/* ── Hostname ───────────────────────────────────────── */}
        <div className="flex flex-col gap-2">
          <label className="text-sm font-medium text-text">Hostname</label>
          <Input {...form.register("hostname")} placeholder="web-01" />
          {form.formState.errors.hostname && (
            <span className="text-xs text-destructive">{form.formState.errors.hostname.message}</span>
          )}
        </div>

        {/* ── Auth method ────────────────────────────────────── */}
        <div className="flex flex-col gap-4">
          <label className="text-sm font-medium text-text">Authentication</label>
          <div className="grid gap-3 sm:grid-cols-2">
            <Card
              onClick={() => setAuthMethod("ssh-key")}
              className={cn(
                "cursor-pointer transition-colors",
                isSshKey
                  ? "ring-2 ring-brand border-brand bg-card/50"
                  : "border-border-subtle hover:border-border/60 hover:bg-surface/50",
              )}
            >
              <CardContent className="flex items-center gap-3 p-5">
                <Icon name="key-round" size="md" className="text-text-muted" />
                <div>
                  <span className="text-sm font-medium text-text">SSH key</span>
                  <span className="text-xs text-text-muted">Connect with your SSH key</span>
                </div>
              </CardContent>
            </Card>
            <Card
              onClick={() => setAuthMethod("password")}
              className={cn(
                "cursor-pointer transition-colors",
                !isSshKey
                  ? "ring-2 ring-brand border-brand bg-card/50"
                  : "border-border-subtle hover:border-border/60 hover:bg-surface/50",
              )}
            >
              <CardContent className="flex items-center gap-3 p-5">
                <Icon name="shield" size="md" className="text-text-muted" />
                <div>
                  <span className="text-sm font-medium text-text">Root password</span>
                  <span className="text-xs text-text-muted">Set or generate a root password</span>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* ── Plan cards ─────────────────────────────────────── */}
        <div className="flex flex-col gap-4">
          <div className="flex items-baseline gap-2">
            <label className="text-sm font-medium text-text">Plan</label>
            {selectedPlan && (
              <span className="text-xs text-text-muted">
                {selectedPlan.cpu} vCPU · {selectedPlan.ramMb} MB RAM · {selectedPlan.storageGb} GB storage
              </span>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {plans.map((p: Plan) => {
              const docker = p.capSet === "docker" || p.capSet === "full"
              const selected = selectedPlanId === p.id
              return (
                <Card
                  key={p.id}
                  onClick={() => setSelectedPlanId(p.id)}
                  className={cn(
                    "cursor-pointer transition-colors",
                    selected
                      ? "ring-2 ring-brand border-brand bg-card/50"
                      : "border-border-subtle hover:border-border/60 hover:bg-surface/50",
                  )}
                >
                  <CardHeader>
                    <CardTitle className="flex items-baseline gap-2">
                      {p.name}
                      <span className="text-xs font-normal text-text-muted">₦{p.priceNgn}</span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="grid gap-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-text-muted">CPU</span>
                      <span className="text-text tabular-nums">{p.cpu} vCPU</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-text-muted">RAM</span>
                      <span className="text-text tabular-nums">{p.ramMb} MB</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-text-muted">Storage</span>
                      <span className="text-text tabular-nums">{p.storageGb} GB</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-text-muted">Docker</span>
                      <span className={cn("text-[10px] font-medium rounded-full px-2 py-0.5", docker ? "bg-success/10 text-success" : "bg-surface text-text-muted")}>
                        {docker ? "Yes" : "No"}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
          {!selectedPlanId && (
            <span className="text-xs text-destructive mt-2">Select a plan</span>
          )}
        </div>

        {/* ── Image cards ────────────────────────────────────── */}
        <div className="flex flex-col gap-4">
          <label className="text-sm font-medium text-text">Image</label>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {IMAGES.map((img) => {
              const selected = selectedImage === img.value
              return (
                <Card
                  key={img.value}
                  onClick={() => setSelectedImage(img.value)}
                  className={cn(
                    "cursor-pointer transition-colors",
                    selected
                      ? "ring-2 ring-brand border-brand bg-card/50"
                      : "border-border-subtle hover:border-border/60 hover:bg-surface/50",
                  )}
                >
                  <CardContent className="flex flex-col items-center gap-3 p-5">
                    <Icon name={img.icon} size="md" className="text-text-muted" />
                    <span className="text-sm font-medium text-text">{img.label}</span>
                    <span className="text-xs text-text-muted">{img.desc}</span>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </div>

        {/* ── SSH key or password ────────────────────────────── */}
        {isSshKey ? (
          <div className="flex flex-col gap-4">
            <label className="text-sm font-medium text-text">SSH key</label>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
              <Card
                onClick={() => setSelectedSshKeyId(null)}
                className={cn(
                  "cursor-pointer transition-colors",
                  selectedSshKeyId === null
                    ? "ring-2 ring-brand border-brand bg-card/50"
                    : "border-border-subtle hover:border-border/60 hover:bg-surface/50",
                )}
              >
                <CardContent className="flex items-center gap-3 p-5">
                  <Icon name="key-round" size="md" className="text-text-muted" />
                  <div>
                    <span className="text-sm font-medium text-text">No SSH key</span>
                    <span className="text-xs text-text-muted">Not available for ssh-key auth</span>
                  </div>
                </CardContent>
              </Card>
              {sshKeys.map((key: SshKey) => {
                const selected = selectedSshKeyId === key.id
                return (
                  <Card
                    key={key.id}
                    onClick={() => setSelectedSshKeyId(key.id)}
                    className={cn(
                      "cursor-pointer transition-colors",
                      selected
                        ? "ring-2 ring-brand border-brand bg-card/50"
                        : "border-border-subtle hover:border-border/60 hover:bg-surface/50",
                    )}
                  >
                    <CardContent className="flex flex-col gap-2 p-5">
                      <Icon name="key-round" size="md" className="text-text-muted" />
                      <span className="text-sm font-medium text-text truncate">{key.name}</span>
                      <span className="text-xs text-text-muted truncate" title={key.fingerprint}>
                        {key.fingerprint}
                      </span>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
            {!sshKeys.length && (
              <span className="text-xs text-destructive mt-2">
                No SSH keys found. Add one in SSH Keys, or switch to root password auth.
              </span>
            )}
            {sshKeys.length && !sshKeySelected && (
              <span className="text-xs text-destructive mt-2">Select an SSH key</span>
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
            <CardContent className="flex items-start gap-3 p-5">
              <div className="flex flex-col gap-1">
                <span className="text-sm font-medium text-text">Paystack checkout</span>
                <span className="text-xs text-text-muted">
                  Wallet balance isn't available yet — instances are provisioned after a successful Paystack checkout.
                </span>
              </div>
            </CardContent>
          </Card>
        </div>

        <Button
          type="submit"
          disabled={
            createInstance.isPending ||
            !selectedPlanId ||
            (isSshKey && !sshKeySelected)
          }
          className="w-full"
        >
          {createInstance.isPending ? "Creating…" : "Create instance"}
        </Button>
      </form>
    </Page>
  )
}
