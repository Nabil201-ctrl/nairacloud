import { createDashboardMetadata } from "@/lib/metadata"

export const metadata = createDashboardMetadata(
  "Migrations",
  "Move an existing server into NairaCloud.",
  "/dashboard/migrations",
)

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
