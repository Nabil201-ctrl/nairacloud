import { createDashboardMetadata } from "@/lib/metadata"
import { Page, PageHeader } from "@/components/app-shell/page"
import { DeleteAccount } from "@/features/account/components/delete-account"

export const metadata = createDashboardMetadata(
  "Delete account",
  "Permanently remove your NairaCloud account and data.",
  "/dashboard/settings/delete",
)

export default function DeleteAccountPage() {
  return (
    <Page width="narrow">
      <PageHeader title="Delete account" description="Remove your account and everything in it." />
      <DeleteAccount />
    </Page>
  )
}
