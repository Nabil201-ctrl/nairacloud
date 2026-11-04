import type { Metadata } from "next"

import { AppShell } from "@/components/app-shell/app-shell"
import { SessionWarmup } from "@/components/app-shell/session-warmup"

export const metadata: Metadata = {
  title: { default: "Dashboard", template: "%s — NairaCloud" },
}

export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return (
    <AppShell>
      <SessionWarmup>{children}</SessionWarmup>
    </AppShell>
  )
}
