import { createDashboardMetadata } from "@/lib/metadata"

export const metadata = createDashboardMetadata(
  "SSH keys",
  "Manage SSH keys used to access your instances.",
  "/dashboard/ssh-keys",
)

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
