import { Suspense } from "react"

import { createMetadata } from "@/lib/metadata"

export const metadata = createMetadata({
  title: "Sign in",
  description: "Sign in to your NairaCloud account.",
  path: "/signin",
  noIndex: true,
})

// The page reads ?callbackUrl (useSearchParams), which needs a Suspense boundary to prerender.
export default function Layout({ children }: { children: React.ReactNode }) {
  return <Suspense>{children}</Suspense>
}
