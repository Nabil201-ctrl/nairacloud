import { createDashboardMetadata } from "@/lib/metadata"

export const metadata = createDashboardMetadata(
  "Usage",
  "Usage, health, and upcoming renewal estimates.",
  "/dashboard/usage",
)

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
