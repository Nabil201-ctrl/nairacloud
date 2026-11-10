import { createDashboardMetadata } from "@/lib/metadata"
import { Overview } from "./overview"

export const metadata = createDashboardMetadata(
  "Overview",
  "Your NairaCloud workspace — instances, status, and quick actions.",
  "/dashboard",
)

export default function OverviewPage() {
  return <Overview />
}
