import { createDashboardMetadata } from "@/lib/metadata"

export const metadata = createDashboardMetadata(
  "Subscriptions",
  "Manage active instance subscriptions.",
  "/dashboard/billing/subscriptions",
)

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
