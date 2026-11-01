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

export type InstanceUsage = z.infer<typeof instanceUsageSchema>

export const usageSummarySchema = z.object({
  instanceCount: z.number(),
  last24h: z.array(
    z.object({
      instanceId: z.string(),
      _avg: z.object({
        cpuPct: z.number(),
        ramMb: z.number(),
        diskGb: z.number(),
        networkMb: z.number(),
      }),
    }),
  ),
  instances: z.array(instanceUsageSchema),
})

export type UsageSummary = z.infer<typeof usageSummarySchema>

export const usageRollupSchema = z.object({
  id: z.string(),
  instanceId: z.string(),
  period: z.string(),
  periodStart: z.string(),
  avgCpuPct: z.number(),
  avgRamMb: z.number(),
  avgDiskGb: z.number(),
  avgNetworkMb: z.number(),
  samples: z.number(),
})

export type UsageRollup = z.infer<typeof usageRollupSchema>

export const usageHistorySchema = z.array(usageRollupSchema)

export type UsageHistory = z.infer<typeof usageHistorySchema>

export const usageHealthSchema = z.object({
  status: z.string(),
  instances: z.number(),
  nodes: z.number(),
})

export type UsageHealth = z.infer<typeof usageHealthSchema>

export const usageSeriesSchema = z.object({
  cpu: z.array(z.object({ timestamp: z.string(), value: z.number() })),
  ram: z.array(z.object({ timestamp: z.string(), value: z.number() })),
  disk: z.array(z.object({ timestamp: z.string(), value: z.number() })),
  network: z.array(z.object({ timestamp: z.string(), value: z.number() })),
})

export type UsageSeries = z.infer<typeof usageSeriesSchema>

export const usageKeys = {
  all: ["usage"] as const,
  summary: () => [...usageKeys.all, "summary"] as const,
  history: () => [...usageKeys.all, "history"] as const,
  health: () => [...usageKeys.all, "health"] as const,
  series: () => [...usageKeys.all, "series"] as const,
}

export const usageSummaryQuery = () =>
  queryOptions({
    queryKey: usageKeys.summary(),
    queryFn: () => apiFetch<UsageSummary>("/v1/usage/summary", { schema: usageSummarySchema }),
    staleTime: 60_000,
  })

export function useUsageSummary() {
  return useQuery(usageSummaryQuery())
}

export const usageHistoryQuery = (months: number) =>
  queryOptions({
    queryKey: [...usageKeys.history(), months] as const,
    queryFn: () =>
      apiFetch<UsageHistory>(`/v1/usage/history?months=${months}`, { schema: usageHistorySchema }),
    staleTime: 60_000,
    enabled: months > 0,
  })

export function useUsageHistory(months: number) {
  return useQuery(usageHistoryQuery(months))
}

export const usageHealthQuery = () =>
  queryOptions({
    queryKey: usageKeys.health(),
    queryFn: () => apiFetch<UsageHealth>("/v1/usage/health", { schema: usageHealthSchema }),
    staleTime: 60_000,
    refetchInterval: 60_000,
  })

export function useUsageHealth() {
  return useQuery(usageHealthQuery())
}

export const usageSeriesQuery = () =>
  queryOptions({
    queryKey: usageKeys.series(),
    queryFn: () => apiFetch<UsageSeries>("/v1/usage/series", { schema: usageSeriesSchema }),
    staleTime: 60_000,
    refetchInterval: 60_000,
  })

export function useUsageSeries() {
  return useQuery(usageSeriesQuery())
}
