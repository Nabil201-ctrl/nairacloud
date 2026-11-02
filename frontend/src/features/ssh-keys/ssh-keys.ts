import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { z } from "zod"

import { apiFetch } from "@/lib/api-client"

export const sshKeySchema = z.object({
  id: z.string(),
  userId: z.string().optional(),
  name: z.string(),
  publicKey: z.string().optional(),
  fingerprint: z.string(),
  createdAt: z.string(),
})

export type SshKey = z.infer<typeof sshKeySchema>

export const sshKeyListSchema = z.array(sshKeySchema)

export type SshKeyList = z.infer<typeof sshKeyListSchema>

export const sshKeyKeys = {
  all: ["ssh-keys"] as const,
  list: () => [...sshKeyKeys.all, "list"] as const,
}

export const sshKeysQuery = () =>
  queryOptions({
    queryKey: sshKeyKeys.list(),
    queryFn: () => apiFetch<SshKeyList>("/v1/ssh-keys", { schema: sshKeyListSchema }),
    staleTime: 60_000,
  })

export function useSshKeys() {
  return useQuery(sshKeysQuery())
}

export const createSshKeySchema = z.object({
  name: z.string().min(1),
  publicKey: z.string().min(1),
})

export type CreateSshKeyInput = z.infer<typeof createSshKeySchema>

export const createSshKeyResponseSchema = sshKeySchema

export function useCreateSshKey() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateSshKeyInput) =>
      apiFetch<SshKey>("/v1/ssh-keys", {
        method: "POST",
        json: input,
        schema: createSshKeyResponseSchema,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: sshKeyKeys.all })
    },
  })
}

export const deleteSshKeyResponseSchema = z.object({
  message: z.string(),
})

export function useDeleteSshKey() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ message: string }>(`/v1/ssh-keys/${id}`, {
        method: "DELETE",
        schema: deleteSshKeyResponseSchema,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: sshKeyKeys.all })
    },
  })
}
