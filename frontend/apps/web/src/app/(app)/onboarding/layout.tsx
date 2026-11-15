import type { Metadata } from "next"

import { AppShell } from "@/components/app-shell/app-shell"
import { SessionWarmup } from "@/components/app-shell/session-warmup"
import { requireActiveSession } from "@/lib/session-server"

export const metadata: Metadata = {
  title: { default: "Onboarding", template: "%s — NairaCloud" },
  description: "Finish setting up your NairaCloud account.",
  robots: { index: false, follow: false },
}

export default async function OnboardingLayout({ children }: { children: React.ReactNode }) {
  await requireActiveSession()
  return (
    <AppShell>
      <SessionWarmup>{children}</SessionWarmup>
    </AppShell>
  )
}
