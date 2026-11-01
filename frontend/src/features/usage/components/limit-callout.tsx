"use client"

import { useUsageSummary } from "@/features/usage/usage"

/** Kept as a placeholder so the usage page still compiles; nairacloud's usage summary has no plan limits. */
export function LimitCallout({ showUsageLink = true }: { showUsageLink?: boolean; className?: string }) {
  const { data } = useUsageSummary()
  if (!data) return null
  return null
}
