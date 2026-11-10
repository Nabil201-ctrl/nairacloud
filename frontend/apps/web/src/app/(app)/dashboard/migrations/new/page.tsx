"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

import { Page, PageHeader } from "@/components/app-shell/page"
import { LinkButton } from "@/components/dashboard"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useInstances } from "@/features/instances/instances"
import { createMigrationSchema, useCreateMigration } from "@/features/migrations/migrations"
import { errorMessage } from "@/lib/errors"

export default function NewMigrationPage() {
  const router = useRouter()
  const createMigration = useCreateMigration()
  const { data: instances } = useInstances()
  const runningInstances = (instances?.items ?? []).filter((instance) => instance.status === "RUNNING")

  const [authMethod, setAuthMethod] = React.useState<"ssh-key" | "ssh-password">("ssh-key")
  const [form, setForm] = React.useState({
    name: "",
    sourceHost: "",
    sourcePort: "22",
    username: "root",
    password: "",
    privateKey: "",
    passphrase: "",
    destinationInstanceId: "",
    label: "",
  })
  const [error, setError] = React.useState<string | null>(null)

  const set = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }))

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    const parsed = createMigrationSchema.safeParse({
      name: form.name || undefined,
      sourceHost: form.sourceHost.trim(),
      sourcePort: Number(form.sourcePort) || 22,
      username: form.username.trim(),
      authMethod,
      password: authMethod === "ssh-password" ? form.password : undefined,
      privateKey: authMethod === "ssh-key" ? form.privateKey : undefined,
      passphrase: authMethod === "ssh-key" ? form.passphrase || undefined : undefined,
      destinationInstanceId: form.destinationInstanceId || undefined,
      label: form.label || undefined,
    })
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the form and try again.")
      return
    }
    if (authMethod === "ssh-password" && !parsed.data.password) {
      setError("Enter the SSH password for the source server.")
      return
    }
    if (authMethod === "ssh-key" && !parsed.data.privateKey) {
      setError("Paste the private key for the source server.")
      return
    }
    try {
      const migration = await createMigration.mutateAsync(parsed.data)
      router.push(`/dashboard/migrations/${migration.id}`)
    } catch (err) {
      setError(errorMessage(err, "We couldn't create that migration."))
    }
  }

  return (
    <Page width="narrow">
      <PageHeader
        title="New migration"
        description="Connect to your existing server. We only read an inventory at this step — nothing is copied until you review and approve it."
        actions={<LinkButton href="/dashboard/migrations" className="h-9">Cancel</LinkButton>}
      />

      <form onSubmit={submit} className="space-y-6 rounded-lg border border-border-secondary p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2 sm:col-span-2">
            <Label htmlFor="name">Name (optional)</Label>
            <Input id="name" value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Old production server" maxLength={80} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="host">Source host</Label>
            <Input id="host" value={form.sourceHost} onChange={(e) => set("sourceHost", e.target.value)} placeholder="203.0.113.10" required autoComplete="off" spellCheck={false} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="port">SSH port</Label>
            <Input id="port" value={form.sourcePort} onChange={(e) => set("sourcePort", e.target.value)} inputMode="numeric" placeholder="22" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="username">Username</Label>
            <Input id="username" value={form.username} onChange={(e) => set("username", e.target.value)} placeholder="root" required autoComplete="off" spellCheck={false} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="label">Label (optional)</Label>
            <Input id="label" value={form.label} onChange={(e) => set("label", e.target.value)} placeholder="old.example.com" maxLength={200} />
          </div>
          <div className="grid gap-2 sm:col-span-2">
            <Label htmlFor="destination">Destination instance (optional)</Label>
            <select
              id="destination"
              value={form.destinationInstanceId}
              onChange={(e) => set("destinationInstanceId", e.target.value)}
              className="h-9 rounded-md border border-border-secondary bg-control px-3 text-sm text-text focus:outline-none"
            >
              <option value="">Choose during assessment</option>
              {runningInstances.map((instance) => (
                <option key={instance.id} value={instance.id}>
                  {instance.hostname ?? instance.id} — {instance.image ?? "instance"}
                </option>
              ))}
            </select>
            <p className="text-xs text-text-muted">The migration runs into an existing running instance. Automatic provisioning is not enabled yet.</p>
          </div>
        </div>

        <div className="space-y-3">
          <Label>Authentication</Label>
          <div className="flex gap-2">
            <Button type="button" variant={authMethod === "ssh-key" ? "default" : "outline"} size="sm" onClick={() => setAuthMethod("ssh-key")}>
              SSH key
            </Button>
            <Button type="button" variant={authMethod === "ssh-password" ? "default" : "outline"} size="sm" onClick={() => setAuthMethod("ssh-password")}>
              Password
            </Button>
          </div>

          {authMethod === "ssh-key" ? (
            <div className="grid gap-4">
              <div className="grid gap-2">
                <Label htmlFor="privateKey">Private key (PEM)</Label>
                <Textarea
                  id="privateKey"
                  value={form.privateKey}
                  onChange={(e) => set("privateKey", e.target.value)}
                  placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"
                  className="min-h-40 font-mono text-xs"
                  autoComplete="off"
                  spellCheck={false}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="passphrase">Key passphrase (optional)</Label>
                <Input id="passphrase" type="password" value={form.passphrase} onChange={(e) => set("passphrase", e.target.value)} autoComplete="new-password" />
              </div>
            </div>
          ) : (
            <div className="grid gap-2">
              <Label htmlFor="password">Temporary SSH password</Label>
              <Input id="password" type="password" value={form.password} onChange={(e) => set("password", e.target.value)} autoComplete="new-password" />
              <p className="text-xs text-text-muted">Prefer a short-lived password or temporary account. Avoid pasting your permanent root password when an SSH key is an option.</p>
            </div>
          )}
        </div>

        <div className="rounded-md border border-border-secondary bg-surface/30 p-3 text-xs text-text-muted">
          Credentials are encrypted at rest, never shown again, and expire automatically. Discovery is read-only. During login, the same AI helper used for node onboarding can answer host-key and yes/no prompts. After inventory, AI reviews what was found and suggests migration notes. We do not change DNS or stop your source server.
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        <div className="flex justify-end gap-2">
          <LinkButton href="/dashboard/migrations" className="h-9">Cancel</LinkButton>
          <Button type="submit" loading={createMigration.isPending}>Create migration</Button>
        </div>
      </form>
    </Page>
  )
}
