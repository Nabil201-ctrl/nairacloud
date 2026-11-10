import { createDashboardMetadata } from "@/lib/metadata"
import { Page, PageHeader } from "@/components/app-shell/page"
import { GeneralSettings } from "@/features/account/components/general-settings"

export const metadata = createDashboardMetadata(
  "Settings",
  "Your NairaCloud profile and account preferences.",
  "/dashboard/settings",
)

export default function GeneralSettingsPage() {
  return (
    <Page width="narrow">
      <PageHeader title="General" description="Your profile and preferences." />
      <GeneralSettings />
    </Page>
  )
}
