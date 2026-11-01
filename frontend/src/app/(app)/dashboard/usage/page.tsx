"use client"

import { EmptyState } from "@/components/ui"
import { Page, PageHeader } from "@/components/app-shell/page"
import { UsageOverview } from "@/features/usage/components/usage-overview"

export default function UsagePage() {
  return (
    <Page width="wide">
      <PageHeader title="Usage" description="Instance usage summary, health metrics, and billing run rate." />
      <UsageOverview />
    </Page>
  )
}
