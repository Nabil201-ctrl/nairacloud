import { queryOptions, useQuery } from "@tanstack/react-query"
import { z } from "zod"

import { apiFetch } from "@/lib/api-client"

/** nairacloud usage summary: GET /v1/usage/summary */
export const instanceUsageSchema = z.object({
  instanceId: z.string(),
  hostname: z.string(),
  plan: z.string(),
  status: z.string(),
})

export const usageSummarySchema = z.object({
  instanceCount: z.number(),
  last24h: z.array(z.object({
    instanceId: z.string(),
    _avg: z.object({
      cpuPct: z.number(),
      ramMb: z.number(),
      diskGb: z.number(),
      networkMb: z.number(),
    }),
  })),
  instances: z.array(instanceUsageSchema),
})

export type UsageSummary = z.infer<typeof usageSummarySchema>

export const usageKeys = {
  all: ["usage"] as const,
  summary: () => [...usageKeys.all, "summary"] as const,
}

export const usageSummaryQuery = () =>
  queryOptions({
    queryKey: usageKeys.summary(),
    queryFn: () => apiFetch("/v1/usage/summary", { schema: usageSummarySchema }),
    staleTime: 60_000,
  })

export function useUsageSummary() {
  return useQuery(usageSummaryQuery())
}
