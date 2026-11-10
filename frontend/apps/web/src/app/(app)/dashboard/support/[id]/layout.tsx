import { createDashboardMetadata } from "@/lib/metadata"

export const metadata = createDashboardMetadata(
  "Support ticket",
  "Support ticket conversation and status.",
  "/dashboard/support",
)

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
