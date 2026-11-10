import { createDashboardMetadata } from "@/lib/metadata"

export const metadata = createDashboardMetadata(
  "Referrals",
  "Invite others and track referral rewards.",
  "/dashboard/referrals",
)

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
