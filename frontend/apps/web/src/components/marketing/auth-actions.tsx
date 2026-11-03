"use client"

import Link from "next/link"

import { cn } from "@/lib/utils"
import { LOGIN_URL, SIGNUP_URL } from "@/lib/site"
import { useViewer } from "@/features/auth/session"
import { AccountMenu } from "@/components/app-shell/header/account-menu"
import { buttonVariants } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"

type MarketingAuthActionsProps = {
  /** Extra classes on the outer flex wrapper. */
  className?: string
  /** Tone for docs (black) vs marketing chrome. */
  tone?: "marketing" | "docs"
}

/**
 * Login/signup when signed out; Dashboard + account menu when the shared
 * nc_access session is present (same cookies as /dashboard).
 */
export function MarketingAuthActions({ className, tone = "marketing" }: MarketingAuthActionsProps) {
  const { data: viewer, isPending } = useViewer()
  const docs = tone === "docs"

  if (isPending) {
    return (
      <div className={cn("flex items-center gap-2", className)}>
        <Skeleton className={cn("h-8 w-20 rounded-full", docs && "bg-neutral-800")} />
        <Skeleton className={cn("size-8 rounded-full", docs && "bg-neutral-800")} />
      </div>
    )
  }

  if (viewer) {
    return (
      <div className={cn("flex items-center gap-2", className)}>
        <Link
          href="/dashboard"
          className={cn(
            buttonVariants({ variant: docs ? "outline" : "default", size: "sm" }),
            docs && "border-neutral-700 bg-transparent text-white hover:bg-neutral-900 hover:text-white",
          )}
        >
          Dashboard
        </Link>
        <AccountMenu />
      </div>
    )
  }

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <Link
        href={LOGIN_URL}
        className={cn(
          buttonVariants({ variant: "outline", size: "sm" }),
          docs && "border-neutral-700 bg-transparent text-neutral-200 hover:bg-neutral-900 hover:text-white",
        )}
      >
        Login
      </Link>
      <Link
        href={SIGNUP_URL}
        className={cn(
          buttonVariants({ variant: docs ? "outline" : "default", size: "sm" }),
          docs && "border-neutral-600 bg-white text-black hover:bg-neutral-200",
        )}
      >
        Sign up
      </Link>
    </div>
  )
}
