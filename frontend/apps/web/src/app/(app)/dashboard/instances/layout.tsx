import { createDashboardMetadata } from "@/lib/metadata"

export const metadata = createDashboardMetadata(
  "Instances",
  "Manage your virtual private servers.",
  "/dashboard/instances",
)

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
