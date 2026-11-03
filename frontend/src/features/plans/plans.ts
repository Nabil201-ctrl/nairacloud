import { queryOptions, useQuery } from "@tanstack/react-query"
import { z } from "zod"

import { apiFetch } from "@/lib/api-client"

export const planSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  description: z.string(),
  cpu: z.number(),
  ramMb: z.number(),
  storageGb: z.number(),
  priceNgn: z.number(),
  includedActiveUsers: z.number().optional(),
  includedTrafficGb: z.number().optional(),
  status: z.string(),
  /** minimal = no nested Docker; docker/full = DinD pool */
  capSet: z.enum(["minimal", "docker", "full"]).optional().default("minimal"),
  dedicated: z.boolean().optional(),
  sortOrder: z.number().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export type Plan = z.infer<typeof planSchema>

export const planListSchema = z.array(planSchema)

export type PlanList = z.infer<typeof planListSchema>

export const planKeys = {
  all: ["plans"] as const,
  list: () => [...planKeys.all, "list"] as const,
  detail: (id: string) => [...planKeys.all, "detail", id] as const,
}

export const plansQuery = () =>
  queryOptions({
    queryKey: planKeys.list(),
    queryFn: () => apiFetch<PlanList>("/v1/plans", { schema: planListSchema }),
    staleTime: 60_000,
  })

export function usePlans() {
  return useQuery(plansQuery())
}

export const planQuery = (id: string) =>
  queryOptions({
    queryKey: planKeys.detail(id),
    queryFn: () => apiFetch<Plan>(`/v1/plans/${id}`, { schema: planSchema }),
    enabled: Boolean(id),
  })

export function usePlan(id: string) {
  return useQuery(planQuery(id))
}
