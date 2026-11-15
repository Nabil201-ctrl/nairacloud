import type { Metadata } from "next"

import { AppShell } from "@/components/app-shell/app-shell"
import { SessionWarmup } from "@/components/app-shell/session-warmup"
import { requireActiveSession } from "@/lib/session-server"

export const metadata: Metadata = {
  title: { default: "Dashboard", template: "%s — NairaCloud" },
  description: "Manage instances, billing, SSH keys, and migrations on NairaCloud.",
  robots: { index: false, follow: false },
}

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  await requireActiveSession()
  return (
    <AppShell>
      <SessionWarmup>{children}</SessionWarmup>
    </AppShell>
  )
}
