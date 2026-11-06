import type { Metadata } from "next"

import { AppShell } from "@/components/app-shell/app-shell"
import { SessionWarmup } from "@/components/app-shell/session-warmup"

export const metadata: Metadata = {
  title: { default: "Onboarding", template: "%s — NairaCloud" },
}

export default function OnboardingLayout({ children }: LayoutProps<"/onboarding">) {
  return (
    <AppShell>
      <SessionWarmup>{children}</SessionWarmup>
    </AppShell>
  )
}
