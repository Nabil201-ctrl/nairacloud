import { createDashboardMetadata } from "@/lib/metadata"

export const metadata = createDashboardMetadata(
  "Migration",
  "Migration progress, inventory, and cutover.",
  "/dashboard/migrations",
)

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
