import { createDashboardMetadata } from "@/lib/metadata"

export const metadata = createDashboardMetadata(
  "Create instance",
  "Launch a new virtual private server on NairaCloud.",
  "/dashboard/instances/new",
)

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
