import { queryOptions, useQuery } from "@tanstack/react-query"
import { z } from "zod"

import { apiFetch } from "@/lib/api-client"
import { instanceHealthSchema } from "@/features/instances/instances"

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
  instances: z.array(
    z.object({
      instanceId: z.string().optional(),
      hostname: z.string(),
      plan: z.string(),
      status: z.string(),
    }),
  ),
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
  summary: z.object({
    instances: z.number(),
    healthy: z.number(),
    degraded: z.number(),
    down: z.number(),
    runningServices: z.number().optional().default(0),
    totalServices: z.number().optional().default(0),
  }),
  instances: z.array(
    instanceHealthSchema.extend({
      hostname: z.string().nullable().optional().default(null),
      instanceStatus: z.string().nullable().optional().default(null),
    }),
  ),
})

export type UsageHealth = z.infer<typeof usageHealthSchema>

export const usageSeriesSchema = z.object({
  range: z.string(),
  granularity: z.string(),
  averages: z.object({
    cpuPct: z.number(),
    ramMb: z.number(),
    diskGb: z.number(),
    networkMb: z.number(),
  }),
  points: z.array(
    z.object({
      label: z.string(),
      periodStart: z.string(),
      instanceId: z.string(),
      cpuPct: z.number(),
      ramMb: z.number(),
      diskGb: z.number(),
      networkMb: z.number(),
      samples: z.number(),
    }),
  ),
})

export type UsageSeries = z.infer<typeof usageSeriesSchema>

export const paygRatesSchema = z.object({
  perExtraCpuNgn: z.number(),
  perExtraRamGbNgn: z.number(),
  perTrafficGbNgn: z.number(),
  includedTrafficGb: z.number(),
  autoscaleCpuThreshold: z.number().optional(),
  autoscaleRamThreshold: z.number().optional(),
  autoscaleCpuMax: z.number().optional(),
  autoscaleRamMbMax: z.number().optional(),
  autoscaleCpuStep: z.number().optional(),
  autoscaleRamMbStep: z.number().optional(),
})

export type PaygRates = z.infer<typeof paygRatesSchema>

export const billingEstimateSchema = z.object({
  totalNgn: z.number(),
  rates: paygRatesSchema.optional(),
  items: z.array(
    z.object({
      subscriptionId: z.string(),
      instanceId: z.string(),
      hostname: z.string().nullable().optional(),
      status: z.string(),
      payAsYouGoEnabled: z.boolean().optional().default(false),
      autoBackupEnabled: z.boolean().optional().default(false),
      nextBillingDate: z.string(),
      quote: z.object({
        lines: z.array(
          z.object({
            code: z.string(),
            label: z.string(),
            quantity: z.number(),
            unit: z.string(),
            unitPriceNgn: z.number(),
            amountNgn: z.number(),
          }),
        ),
        totalNgn: z.number(),
        overage: z
          .object({
            cpu: z.number().optional(),
            ramGb: z.number().optional(),
            trafficGb: z.number().optional(),
          })
          .passthrough()
          .optional(),
      }),
    }),
  ),
})

export type BillingEstimate = z.infer<typeof billingEstimateSchema>

export const paygCostSeriesSchema = z.object({
  enabled: z.boolean(),
  days: z.number(),
  rates: paygRatesSchema.optional(),
  points: z.array(
    z.object({
      date: z.string(),
      totalNgn: z.number(),
      baseNgn: z.number(),
      overageNgn: z.number(),
    }),
  ),
})

export type PaygCostSeries = z.infer<typeof paygCostSeriesSchema>

export const usageKeys = {
  all: ["usage"] as const,
  summary: () => [...usageKeys.all, "summary"] as const,
  history: () => [...usageKeys.all, "history"] as const,
  health: () => [...usageKeys.all, "health"] as const,
  series: () => [...usageKeys.all, "series"] as const,
  billingEstimate: () => [...usageKeys.all, "billing-estimate"] as const,
  paygRates: () => [...usageKeys.all, "payg-rates"] as const,
  paygCostSeries: (days: number) => [...usageKeys.all, "payg-cost-series", days] as const,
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

export const billingEstimateQuery = () =>
  queryOptions({
    queryKey: usageKeys.billingEstimate(),
    queryFn: () =>
      apiFetch<BillingEstimate>("/v1/usage/billing-estimate", { schema: billingEstimateSchema }),
    staleTime: 60_000,
  })

export function useBillingEstimate() {
  return useQuery(billingEstimateQuery())
}

export const paygRatesQuery = () =>
  queryOptions({
    queryKey: usageKeys.paygRates(),
    queryFn: () => apiFetch<PaygRates>("/v1/usage/payg-rates", { schema: paygRatesSchema }),
    staleTime: 5 * 60_000,
  })

export function usePaygRates() {
  return useQuery(paygRatesQuery())
}

export const paygCostSeriesQuery = (days = 30) =>
  queryOptions({
    queryKey: usageKeys.paygCostSeries(days),
    queryFn: () =>
      apiFetch<PaygCostSeries>(`/v1/usage/payg-cost-series?days=${days}`, {
        schema: paygCostSeriesSchema,
      }),
    staleTime: 60_000,
  })

export function usePaygCostSeries(days = 30) {
  return useQuery(paygCostSeriesQuery(days))
}
