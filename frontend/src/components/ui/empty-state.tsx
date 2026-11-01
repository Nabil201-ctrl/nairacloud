"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { Skeleton } from "@/components/ui/skeleton"

type EmptyStateProps = {
  title: string
  body?: string
  icon?: React.ReactNode
  action?: React.ReactNode
  className?: string
}

export function EmptyState({ title, body, icon, action, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center justify-center text-center p-12", className)}>
      {icon && <div className="mb-4">{icon}</div>}
      <h2 className="text-lg font-semibold text-text">{title}</h2>
      {body && <p className="mt-2 text-sm text-text-muted max-w-xs">{body}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}
