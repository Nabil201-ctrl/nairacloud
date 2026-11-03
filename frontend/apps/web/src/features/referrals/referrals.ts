import { queryOptions, useQuery } from "@tanstack/react-query"
import { z } from "zod"

import { apiFetch } from "@/lib/api-client"

export const referralHistorySchema = z.object({
  id: z.string(),
  user: z.string(),
  status: z.string(),
  amount: z.number(),
  date: z.string(),
})

export type ReferralHistory = z.infer<typeof referralHistorySchema>

export const referralSchema = z.object({
  referralCode: z.string(),
  stats: z.object({
    totalSignups: z.number(),
    conversionRate: z.number(),
    totalEarned: z.number(),
  }),
  history: z.array(referralHistorySchema),
})

export type Referral = z.infer<typeof referralSchema>

export const referralKeys = {
  all: ["referrals"] as const,
  current: () => [...referralKeys.all, "current"] as const,
}

export const referralQuery = () =>
  queryOptions({
    queryKey: referralKeys.current(),
    queryFn: () => apiFetch<Referral>("/v1/referrals", { schema: referralSchema }),
    staleTime: 60_000,
  })

export function useReferrals() {
  return useQuery(referralQuery())
}
