import { createDashboardMetadata } from "@/lib/metadata"

export const metadata = createDashboardMetadata(
  "New migration",
  "Connect a source server and start discovery.",
  "/dashboard/migrations/new",
)

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
