import { createDashboardMetadata } from "@/lib/metadata"

export const metadata = createDashboardMetadata(
  "Billing",
  "Billing, payments, and invoices for your account.",
  "/dashboard/billing",
)

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
