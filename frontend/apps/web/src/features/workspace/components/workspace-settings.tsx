"use client"

import { useState } from "react"
import { toast } from "sonner"

import { useCreateWorkspace, useOrganizations, useWorkspaces } from "@/features/workspace/workspace"
import { PageSection } from "@/components/app-shell/page"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Icon } from "@/components/shared/icon"
import { Skeleton } from "@/components/ui/skeleton"

export function WorkspaceSettings() {
  const organizationsQuery = useOrganizations()
  const organization = organizationsQuery.data?.[0]
  const workspacesQuery = useWorkspaces(organization?.id ?? "")
  const createWorkspace = useCreateWorkspace(organization?.id ?? "")
  const [name, setName] = useState("")

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const normalized = name.trim()
    if (normalized.length < 2) {
      toast.error("Workspace name must contain at least 2 characters.")
      return
    }
    try {
      await createWorkspace.mutateAsync(normalized)
      setName("")
      toast.success("Workspace created.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create workspace.")
    }
  }

  if (organizationsQuery.isPending || (organization && workspacesQuery.isPending)) {
    return <div className="grid gap-3"><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /></div>
  }

  if (!organization) {
    return <p className="text-sm text-muted-foreground">No organization is available for this account.</p>
  }

  return (
    <div className="grid gap-8">
      {organization.role === "owner" ? (
        <PageSection
          title="Create a workspace"
          description="Workspaces separate projects and infrastructure within your organization. Organization members can access its workspaces."
          variant="card"
        >
          <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row">
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Production"
              aria-label="Workspace name"
              maxLength={80}
            />
            <Button type="submit" loading={createWorkspace.isPending} disabled={!name.trim()}>
              <Icon name="plus" />
              Create workspace
            </Button>
          </form>
        </PageSection>
      ) : (
        <p className="text-sm text-muted-foreground">Only organization owners can create workspaces. You can still switch between available workspaces.</p>
      )}

      <PageSection title="Your workspaces" description={organization.name} variant="card">
        <div className="divide-y divide-border">
          {workspacesQuery.data?.map((workspace) => (
            <div key={workspace.id} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{workspace.name}</p>
                <p className="text-xs text-muted-foreground">
                  {workspace.slug}{workspace.isDefault ? " · Default workspace" : ""}
                </p>
              </div>
              {workspace.isDefault && <span className="text-xs text-muted-foreground">Default</span>}
            </div>
          ))}
          {!workspacesQuery.data?.length && (
            <p className="py-3 text-sm text-muted-foreground">No workspaces found.</p>
          )}
        </div>
      </PageSection>
    </div>
  )
}
