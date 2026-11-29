"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"

import { useCurrentAccount, useOrganizations, useWorkspaces } from "@/features/workspace/workspace"
import { Icon } from "@/components/shared/icon"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"
import { CrumbTrigger } from "@/components/app-shell/header/crumb"

/** Organization/workspace selector. The API independently validates X-Workspace-Id on every request. */
export function WorkspaceSwitcher() {
  const router = useRouter()
  const { data: account, isPending: accountPending } = useCurrentAccount()
  const { data: organizations, isPending: organizationsPending } = useOrganizations()
  const organization = organizations?.[0]
  const { data: workspaces, isPending: workspacesPending } = useWorkspaces(organization?.id ?? "")
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null)

  useEffect(() => {
    if (!workspaces?.length || activeWorkspaceId) return
    const stored = window.localStorage.getItem("nc_active_workspace_id")
    const selected = workspaces.find((workspace) => workspace.id === stored)
      ?? workspaces.find((workspace) => workspace.isDefault)
      ?? workspaces[0]
    if (selected) {
      setActiveWorkspaceId(selected.id)
      if (stored !== selected.id) {
        window.localStorage.setItem("nc_active_workspace_id", selected.id)
        router.refresh()
      }
    }
  }, [workspaces, activeWorkspaceId, router])

  const activeWorkspace = useMemo(
    () => workspaces?.find((workspace) => workspace.id === activeWorkspaceId) ?? workspaces?.find((workspace) => workspace.isDefault),
    [workspaces, activeWorkspaceId],
  )
  const label = activeWorkspace?.name ?? organization?.name ?? account?.name ?? account?.email ?? "Workspace"
  const pending = accountPending || organizationsPending || workspacesPending

  function selectWorkspace(id: string) {
    if (id === activeWorkspaceId) return
    window.localStorage.setItem("nc_active_workspace_id", id)
    setActiveWorkspaceId(id)
    // Reloading ensures every cached resource query is reissued under the new tenant context.
    window.location.reload()
  }

  return (
    <li className="min-w-0">
      <DropdownMenu>
        <CrumbTrigger label={`Workspace: ${label}`}>
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-brand to-emerald-400 text-[0.625rem] font-semibold text-white">
            {label.charAt(0).toUpperCase()}
          </span>
          {pending ? <Skeleton className="h-4 w-24" /> : <span className="hidden truncate sm:inline">{label}</span>}
          <Icon name="chevron-down" size="xs" className="text-muted-foreground" />
        </CrumbTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="text-xs text-muted-foreground">
              {organization?.name ?? "Organization"}
            </DropdownMenuLabel>
            {workspaces?.map((workspace) => (
              <DropdownMenuItem key={workspace.id} onClick={() => selectWorkspace(workspace.id)}>
                <span className="truncate">{workspace.name}</span>
                {workspace.id === activeWorkspace?.id && <Icon name="check" size="xs" className="ml-auto" />}
              </DropdownMenuItem>
            ))}
            {!pending && !workspaces?.length && (
              <DropdownMenuItem disabled>No workspaces available</DropdownMenuItem>
            )}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => router.push("/dashboard/usage")}>
            <Icon name="gauge" />
            Usage
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => router.push("/dashboard/settings")}>
            <Icon name="settings" />
            Settings
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}
