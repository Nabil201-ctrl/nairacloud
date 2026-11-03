import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { z } from "zod"

import { apiFetch } from "@/lib/api-client"

export const apiKeySchema = z.object({
  id: z.string().nullable().default(null),
  name: z.string().nullable().default(""),
  prefix: z.string().nullable().default(null),
  key: z.string().nullable().optional(),
  lastUsedAt: z.string().nullable().default(null),
  createdAt: z.string().nullable().default(null),
})

export type ApiKey = z.infer<typeof apiKeySchema>

export const apiKeyListSchema = z.array(apiKeySchema)

export type ApiKeyList = z.infer<typeof apiKeyListSchema>

export const apiKeyKeys = {
  all: ["api-keys"] as const,
  list: () => [...apiKeyKeys.all, "list"] as const,
}

export const apiKeysQuery = () =>
  queryOptions({
    queryKey: apiKeyKeys.list(),
    queryFn: () => apiFetch<ApiKeyList>("/v1/api-keys", { schema: apiKeyListSchema }),
    staleTime: 60_000,
  })

export function useApiKeys() {
  return useQuery(apiKeysQuery())
}

export const createApiKeySchema = z.object({
  name: z.string().min(1),
})

export type CreateApiKeyInput = z.infer<typeof createApiKeySchema>

export const createApiKeyResponseSchema = apiKeySchema

export function useCreateApiKey() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateApiKeyInput) =>
      apiFetch<ApiKey>("/v1/api-keys", {
        method: "POST",
        json: input,
        schema: createApiKeyResponseSchema,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: apiKeyKeys.all })
    },
  })
}

export const deleteApiKeyResponseSchema = z.object({
  message: z.string(),
})

export function useDeleteApiKey() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ message: string }>(`/v1/api-keys/${id}`, {
        method: "DELETE",
        schema: deleteApiKeyResponseSchema,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: apiKeyKeys.all })
    },
  })
}
