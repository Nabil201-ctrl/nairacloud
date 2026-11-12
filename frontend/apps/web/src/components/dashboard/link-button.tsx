"use client"

import * as React from "react"

import Link from "next/link"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

type LinkButtonProps = {
  href: string
  children: React.ReactNode
  className?: string
  disabled?: boolean
}

export function LinkButton({ href, children, className, disabled }: LinkButtonProps) {
  if (disabled) {
    return (
      <span
        className={cn(
          "inline-flex items-center justify-center rounded-md border border-border-subtle bg-control px-4 py-2 text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50",
          className,
        )}
        aria-disabled="true"
      >
        {children}
      </span>
    )
  }
  return (
    <Link href={href} className={cn("inline-flex items-center justify-center rounded-md border border-border-subtle bg-control px-4 py-2 text-sm font-medium transition-colors hover:bg-surface/60 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none disabled:opacity-50", className)}>
      {children}
    </Link>
  )
}
