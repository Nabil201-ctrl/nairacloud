import { createDashboardMetadata } from "@/lib/metadata"

export const metadata = createDashboardMetadata(
  "Instance",
  "Instance details, networking, backups, and controls.",
  "/dashboard/instances",
)

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
