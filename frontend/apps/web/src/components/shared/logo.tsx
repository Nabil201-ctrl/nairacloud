import Image from "next/image"
import Link from "next/link"

import { cn } from "@/lib/utils"

type LogoProps = {
  className?: string
  /** Render the wordmark next to the mark. */
  wordmark?: boolean
  /** Kept for callers; signature variant falls back to the typeset wordmark. */
  variant?: "text" | "signature"
}

/** The brand lockup: NairaCloud mark + wordmark. */
export function Logo({ className, wordmark = true }: LogoProps) {
  return (
    <Link
      href="/"
      aria-label="NairaCloud home"
      className={cn(
        "inline-flex items-center gap-2 rounded-md text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        className,
      )}
    >
      <Image src="/logo.png" alt="" width={24} height={24} className="size-6 object-contain" priority />
      {wordmark && <span className="font-heading text-lg font-medium tracking-tight">NairaCloud</span>}
    </Link>
  )
}

/** Typeset wordmark for footers that previously used a hand-signed mask. */
export function SignatureWordmark({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("font-heading text-2xl font-semibold tracking-tight", className)}>
      NairaCloud
    </span>
  )
}
