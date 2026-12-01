import type { Metadata } from "next"
import type React from "react"

// The product app lives here, under /dashboard. Not indexed.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <div data-app className="flex min-h-full flex-1 flex-col">{children}</div>
}
