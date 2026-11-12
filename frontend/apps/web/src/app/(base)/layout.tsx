import type { ReactNode } from "react"
import localFont from "next/font/local"
import { SiteNav } from "@/components/site-nav"
import { SiteFooter } from "@/components/site-footer"
import { MotionProvider } from "@/components/marketing/motion"
import { ProvisioningNotice } from "@/components/shared/provisioning-notice"

const hostGrotesk = localFont({
  src: "./fonts/HostGrotesk-Variable.woff2",
  variable: "--font-host-grotesk",
  weight: "300 800",
  display: "swap",
})

/** Old platform marketing chrome: nav, footer, Host Grotesk. Dashboard stays on the new UI shell. */
export default function BaseLayout({ children }: { children: ReactNode }) {
  return (
    <div
      className={`${hostGrotesk.variable} marketing min-h-[100dvh] overflow-x-clip bg-bg text-text antialiased selection:bg-accent/30 selection:text-text`}
    >
      <MotionProvider>
        <SiteNav />
        <ProvisioningNotice hideOnLanding containerClassName="mx-auto w-full max-w-[1320px] px-5 pt-4 sm:px-8 lg:px-10" />
        {children}
        <SiteFooter />
      </MotionProvider>
    </div>
  )
}
