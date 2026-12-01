import { createDashboardMetadata } from "@/lib/metadata"
import { Page, PageHeader } from "@/components/app-shell/page"
import { WorkspaceSettings } from "@/features/workspace/components/workspace-settings"

export const metadata = createDashboardMetadata(
  "Workspaces",
  "Manage the workspaces in your organization.",
  "/dashboard/settings/workspaces",
)

export default function WorkspacesPage() {
  return (
    <Page width="narrow">
      <PageHeader title="Workspaces" description="Organize your projects and cloud resources." />
      <WorkspaceSettings />
    </Page>
  )
}
