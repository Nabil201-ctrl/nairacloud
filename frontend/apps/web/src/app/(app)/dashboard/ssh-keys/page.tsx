"use client"

import * as React from "react"
import Link from "next/link"
import { EmptyState } from "@/components/ui"
import { Page, PageHeader } from "@/components/app-shell/page"
import { useSshKeys, useCreateSshKey, useDeleteSshKey } from "@/features/ssh-keys/ssh-keys"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { toast } from "sonner"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import * as z from "zod"
import { useDashboardAccess } from "@/features/settings/public-settings"
import { AccessNotice } from "@/components/shared/access-notice"

const addKeySchema = z.object({
  name: z.string().min(1, "Enter a name"),
  publicKey: z.string().min(1, "Paste your public key"),
})

export default function SshKeysPage() {
  const access = useDashboardAccess()
  const { data, isPending, error } = useSshKeys()
  const addKey = useCreateSshKey()
  const deleteKey = useDeleteSshKey()
  const [open, setOpen] = React.useState(false)

  const form = useForm<z.infer<typeof addKeySchema>>({
    resolver: zodResolver(addKeySchema),
    defaultValues: { name: "", publicKey: "" },
  })

  if (isPending) {
    return (
      <Page width="wide">
        <PageHeader title="SSH keys" description="Manage SSH keys for instance access." />
        <div className="rounded-lg border border-border-subtle bg-card p-5 h-64 flex items-center justify-center">
          <span className="text-text-muted">Loading SSH keys…</span>
        </div>
      </Page>
    )
  }
  if (error) {
    return (
      <Page width="wide">
        <PageHeader title="SSH keys" description="Manage SSH keys for instance access." />
        <div className="rounded-lg border border-border-subtle bg-card p-5 max-w-2xl">
          <p className="text-text-muted">Failed to load SSH keys.</p>
        </div>
      </Page>
    )
  }

  const onSubmit = async (values: z.infer<typeof addKeySchema>) => {
    try {
      await addKey.mutateAsync(values)
      setOpen(false)
      form.reset()
      toast.success("SSH key added")
    } catch {
      // error handled by sonner toast in mutation or fallback
    }
  }

  return (
    <Page width="wide">
      {!access.actionEnabled("ssh-keys.create") && <AccessNotice>Adding SSH keys is unavailable because an administrator temporarily disabled it.</AccessNotice>}
      <PageHeader
        title="SSH keys"
        description="Add and manage SSH keys for secure access to your instances."
        actions={access.actionEnabled("ssh-keys.create") ? (
          <Button onClick={() => setOpen(true)}>Add SSH key</Button>
        ) : undefined}
      />
      {(data?.length ?? 0) === 0 ? (
        <EmptyState title="No SSH keys" body="Add an SSH key to connect to your instances securely." />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border-subtle">
          <table className="w-full table-fixed border-collapse text-left">
            <thead className="bg-surface/50">
              <tr className="border-b border-border-subtle text-xs text-text-muted">
                <th scope="col" className="w-[20%] min-w-0 px-4 py-3 font-medium">Name</th>
                <th scope="col" className="w-[44%] min-w-0 px-4 py-3 font-medium">Public key</th>
                <th scope="col" className="w-[20%] min-w-0 px-4 py-3 font-medium">Fingerprint</th>
                <th scope="col" className="w-[16%] min-w-0 px-4 py-3 font-medium">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-faint">
              {data.map((k) => (
                <tr key={k.id} className="transition-colors hover:bg-surface/40">
                  <td className="min-w-0 px-4 py-3">
                    <span className="font-mono text-sm text-text">{k.name}</span>
                  </td>
                  <td className="min-w-0 px-4 py-3">
                    <span className="font-mono text-xs text-text-muted truncate block">{k.publicKey}</span>
                  </td>
                  <td className="min-w-0 px-4 py-3 font-mono text-xs text-text">{k.fingerprint}</td>
                  <td className="min-w-0 px-4 py-3 text-xs text-text-muted">{new Date(k.createdAt).toLocaleDateString("en-NG")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add SSH key</DialogTitle>
            <DialogDescription>Paste your public SSH key to connect to instances.</DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4 pt-4">
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-text">Name</label>
                <Input {...form.register("name")} placeholder="My laptop key" />
                {form.formState.errors.name && <span className="text-xs text-destructive">{form.formState.errors.name.message}</span>}
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-text">Public key</label>
              <Input {...form.register("publicKey")} placeholder="ssh-ed25519 AAAAC3NzaC1lZDI1NTE5..." />
              {form.formState.errors.publicKey && <span className="text-xs text-destructive">{form.formState.errors.publicKey.message}</span>}
            </div>
            <Button type="submit" disabled={addKey.isPending} className="w-full">
              {addKey.isPending ? "Adding…" : "Add key"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </Page>
  )
}
