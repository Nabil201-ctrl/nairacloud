import { queryOptions, useQuery } from "@tanstack/react-query"
import { z } from "zod"

import { apiFetch } from "@/lib/api-client"

/** Nairacloud has no workspace concept; the "workspace" is the signed-in user's account. */
export const accountSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  email: z.string(),
  image: z.string().nullable().optional(),
})

export type Account = z.infer<typeof accountSchema>

export const accountKeys = {
  current: () => ["account", "current"] as const,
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

export function useCurrentAccount() {
  return useQuery(currentAccountQuery())
}
