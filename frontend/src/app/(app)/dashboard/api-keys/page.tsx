"use client"

import * as React from "react"
import Link from "next/link"
import { EmptyState } from "@/components/ui"
import { Page, PageHeader } from "@/components/app-shell/page"
import { useApiKeys, useCreateApiKey, useDeleteApiKey } from "@/features/api-keys/api-keys"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { toast } from "sonner"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import * as z from "zod"

const addKeySchema = z.object({
  name: z.string().min(1, "Enter a name"),
})

export default function ApiKeysPage() {
  const { data, isPending, error } = useApiKeys()
  const addKey = useCreateApiKey()
  const deleteKey = useDeleteApiKey()
  const [open, setOpen] = React.useState(false)

  const form = useForm<z.infer<typeof addKeySchema>>({
    resolver: zodResolver(addKeySchema),
    defaultValues: { name: "" },
  })

  if (isPending) {
    return (
      <Page width="wide">
        <PageHeader title="API keys" description="Manage API keys for programmatic access." />
        <div className="rounded-lg border border-border-subtle bg-card p-5 h-64 flex items-center justify-center">
          <span className="text-text-muted">Loading API keys…</span>
        </div>
      </Page>
    )
  }
  if (error) {
    return (
      <Page width="wide">
        <PageHeader title="API keys" description="Manage API keys for programmatic access." />
        <div className="rounded-lg border border-border-subtle bg-card p-5 max-w-2xl">
          <p className="text-text-muted">Failed to load API keys.</p>
        </div>
      </Page>
    )
  }

  const onSubmit = async (values: z.infer<typeof addKeySchema>) => {
    try {
      await addKey.mutateAsync(values)
      setOpen(false)
      form.reset()
      toast.success("API key created")
    } catch {
      // error handled by sonner toast in mutation or fallback
    }
  }

  return (
    <Page width="wide">
      <PageHeader
        title="API keys"
        description="Create and manage API keys for programmatic access to nairacloud."
        actions={
          <DialogTrigger>
            <Button>Add API key</Button>
          </DialogTrigger>
        }
      />
      {(data?.length ?? 0) === 0 ? (
        <EmptyState title="No API keys" body="Create an API key to access nairacloud programmatically." />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border-subtle">
          <table className="w-full table-fixed border-collapse text-left">
            <thead className="bg-surface/50">
              <tr className="border-b border-border-subtle text-xs text-text-muted">
                <th scope="col" className="w-[20%] px-4 py-3 font-medium">Name</th>
                <th scope="col" className="w-[44%] px-4 py-3 font-medium">Key (truncated)</th>
                <th scope="col" className="w-[16%] px-4 py-3 font-medium">Last used</th>
                <th scope="col" className="w-[20%] px-4 py-3 font-medium">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-faint">
              {data.map((k) => (
                <tr key={k.id} className="transition-colors hover:bg-surface/40">
                  <td className="px-4 py-3">
                    <span className="font-mono text-sm text-text">{k.name}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-mono text-xs text-text-muted truncate block max-w-[520px]">{k.key ?? "••••••••"}</span>
                  </td>
                  <td className="px-4 py-3 text-xs text-text-muted">{k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleDateString("en-NG") : "—"}</td>
                  <td className="px-4 py-3 text-xs text-text-muted">{k.createdAt ? new Date(k.createdAt).toLocaleDateString("en-NG") : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add API key</DialogTitle>
            <DialogDescription>Create a new API key for programmatic access.</DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4 pt-4">
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-text">Name</label>
              <Input {...form.register("name")} placeholder="My API key" />
              {form.formState.errors.name && <span className="text-xs text-destructive">{form.formState.errors.name.message}</span>}
            </div>
            <Button type="submit" disabled={addKey.isPending} className="w-full">
              {addKey.isPending ? "Creating…" : "Create key"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </Page>
  )
}
