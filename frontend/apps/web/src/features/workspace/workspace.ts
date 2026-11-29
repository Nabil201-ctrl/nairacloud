import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { z } from "zod"

import { apiFetch } from "@/lib/api-client"

export const accountSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  email: z.string(),
  image: z.string().nullable().optional(),
})

export type Account = z.infer<typeof accountSchema>

export const organizationSchema = z.object({
  id: z.string(),
  name: z.string().nullish().transform((name) => name ?? "Organization"),
  ownerId: z.string().nullish().transform((ownerId) => ownerId ?? ""),
  role: z.enum(["owner", "member"]),
  createdAt: z.coerce.date(),
})
export type Organization = z.infer<typeof organizationSchema>

export const workspaceSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  name: z.string(),
  slug: z.string(),
  createdBy: z.string(),
  isDefault: z.boolean(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
})
export type Workspace = z.infer<typeof workspaceSchema>

export const accountKeys = {
  current: () => ["account", "current"] as const,
  organizations: () => ["organizations"] as const,
  workspaces: (organizationId: string) => ["organizations", organizationId, "workspaces"] as const,
}

export const currentAccountQuery = () =>
  queryOptions({
    queryKey: accountKeys.current(),
    queryFn: async () => {
      try {
        return await apiFetch<Account>("/v1/auth/me", { schema: accountSchema })
      } catch {
        return null
      }
    },
    staleTime: 5 * 60_000,
  })

export const organizationsQuery = () =>
  queryOptions({
    queryKey: accountKeys.organizations(),
    queryFn: () => apiFetch("/v1/organizations/me", { schema: z.array(organizationSchema) }),
    staleTime: 60_000,
  })

export const workspacesQuery = (organizationId: string) =>
  queryOptions({
    queryKey: accountKeys.workspaces(organizationId),
    queryFn: () => apiFetch(
      `/v1/organizations/${encodeURIComponent(organizationId)}/workspaces`,
      { schema: z.array(workspaceSchema) },
    ),
    enabled: Boolean(organizationId),
    staleTime: 60_000,
  })

export function useCurrentAccount() {
  return useQuery(currentAccountQuery())
}

export function useOrganizations() {
  return useQuery(organizationsQuery())
}

export function useWorkspaces(organizationId: string) {
  return useQuery(workspacesQuery(organizationId))
}

export function useCreateWorkspace(organizationId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (name: string) => apiFetch(
      `/v1/organizations/${encodeURIComponent(organizationId)}/workspaces`,
      { method: "POST", json: { name }, schema: workspaceSchema },
    ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: accountKeys.workspaces(organizationId) }),
  })
}

export function useRenameWorkspace(workspaceId: string, organizationId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (name: string) => apiFetch(
      `/v1/workspaces/${encodeURIComponent(workspaceId)}`,
      { method: "PATCH", json: { name }, schema: workspaceSchema },
    ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: accountKeys.workspaces(organizationId) }),
  })
}
