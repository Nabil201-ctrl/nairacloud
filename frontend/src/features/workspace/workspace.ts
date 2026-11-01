import { queryOptions, useQuery } from "@tanstack/react-query"
import { z } from "zod"

import { apiFetch } from "@/lib/api-client"

/** Nairacloud has no workspace concept; the "workspace" is the signed-in user's account. */
export const accountSchema = z.object({
  name: z.string().nullable(),
  email: z.string(),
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
        const viewer = await apiFetch("/v1/auth/me", {
          schema: z.object({ id: z.string(), name: z.string().nullable(), email: z.string(), image: z.string().nullable() }),
        })
        return { name: viewer.name, email: viewer.email }
      } catch {
        return null
      }
    },
    staleTime: 5 * 60_000,
  })

export function useCurrentAccount() {
  return useQuery(currentAccountQuery())
}
