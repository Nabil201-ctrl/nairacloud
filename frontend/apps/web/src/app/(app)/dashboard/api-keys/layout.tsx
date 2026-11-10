import { createDashboardMetadata } from "@/lib/metadata"

export const metadata = createDashboardMetadata(
  "API keys",
  "Create and revoke API keys for the NairaCloud API.",
  "/dashboard/api-keys",
)

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
