"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

type StatusDotProps = {
  status: string
  className?: string
}

const statusColors: Record<string, string> = {
  RUNNING: "bg-success text-success",
  ACTIVE: "bg-success text-success",
  CREATING: "bg-warning text-warning",
  BOOTING: "bg-warning text-warning",
  REBUILDING: "bg-warning text-warning",
  RESTARTING: "bg-warning text-warning",
  PROVISIONING: "bg-warning text-warning",
  PENDING: "bg-warning text-warning",
  WAITLISTED: "bg-muted text-muted-foreground",
  STOPPED: "bg-destructive text-destructive",
  STOPPING: "bg-destructive text-destructive",
  ERROR: "bg-destructive text-destructive",
  FAILED: "bg-destructive text-destructive",
  OFFLINE: "bg-destructive text-destructive",
  DOWN: "bg-destructive text-destructive",
  SUSPENDED: "bg-destructive text-destructive",
  PAUSED: "bg-destructive text-destructive",
  DEGRADED: "bg-destructive text-destructive",
  MAINTENANCE: "bg-destructive text-destructive",
  ONLINE: "bg-success text-success",
}

export function StatusDot({ status, className }: StatusDotProps) {
  const key = status.trim().toUpperCase()
  const color = statusColors[key] || "bg-muted text-muted-foreground"

  return (
    <span
      className={cn(
        "flex h-2 w-2 items-center rounded-full",
        color,
        className,
      )}
      aria-label={status}
    />
  )
}
