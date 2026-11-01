"use client"

import * as React from "react"

import Link from "next/link"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

type ErrorStateProps = {
  title: string
  message?: string
  onRetry?: () => void
  retryLabel?: string
  className?: string
  retrying?: boolean
}

export function ErrorState({ title, message, onRetry, retryLabel = "Try again", className, retrying }: ErrorStateProps) {
  return (
    <div className={cn("flex flex-col items-center justify-center text-center p-8 md:p-12", className)}>
      <h2 className="text-lg font-semibold text-text">{title}</h2>
      {message && <p className="mt-2 text-sm text-text-muted max-w-md">{message}</p>}
      {onRetry && (
        <Button key="retry" onClick={onRetry} disabled={retrying} className="mt-6">
          {retrying ? "Retrying…" : retryLabel}
        </Button>
      )}
    </div>
  )
}
