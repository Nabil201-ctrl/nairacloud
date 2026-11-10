import { createDashboardMetadata } from "@/lib/metadata"

export const metadata = createDashboardMetadata(
  "Support",
  "Open and track support tickets.",
  "/dashboard/support",
)

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
