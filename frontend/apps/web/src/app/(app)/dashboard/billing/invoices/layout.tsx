import { createDashboardMetadata } from "@/lib/metadata"

export const metadata = createDashboardMetadata(
  "Invoices",
  "Download and review your NairaCloud invoices.",
  "/dashboard/billing/invoices",
)

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
