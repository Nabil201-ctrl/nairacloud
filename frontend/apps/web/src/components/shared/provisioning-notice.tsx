"use client"

import { useEffect, useState } from "react"
import { usePathname } from "next/navigation"

import { Icon } from "@/components/shared/icon"
import { cn } from "@/lib/utils"
import { useProvisioningNotice } from "@/features/settings/public-settings"

type ProvisioningNoticeProps = {
  /** Extra classes for the notice card. */
  className?: string
  /** Optional outer layout (width, padding) — collapses with the notice. */
  containerClassName?: string
  /** Keep the marketing landing page clear of the notice. */
  hideOnLanding?: boolean
}

function formatRemaining(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  if (days > 0) return `${days}d ${hours}h ${minutes}m`
  if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`
  return `${minutes}m ${seconds}s`
}

/**
 * Admin-controlled launch banner. It is rendered by every customer page group
 * (dashboard, auth and marketing). While enabled it also pauses provisioning.
 */
export function ProvisioningNotice({ className, containerClassName, hideOnLanding = false }: ProvisioningNoticeProps) {
  const pathname = usePathname()
  const { show, title, message, deadline } = useProvisioningNotice()
  const [remaining, setRemaining] = useState<number | null>(null)

  useEffect(() => {
    if (!deadline) {
      setRemaining(null)
      return
    }
    const target = new Date(deadline).getTime()
    if (Number.isNaN(target)) {
      setRemaining(null)
      return
    }
    const tick = () => setRemaining(target - Date.now())
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [deadline])

  if (!show || (hideOnLanding && pathname === "/")) return null

  const countdown = remaining !== null && remaining > 0 ? formatRemaining(remaining) : null

  return (
    <div className={containerClassName}>
      <div
        role="status"
        aria-live="polite"
        className={cn(
          "flex items-start gap-3 rounded-xl border border-warning/35 bg-warning/[0.07] px-4 py-3",
          className,
        )}
      >
        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-warning/10 text-warning">
          <Icon name="clock" size="sm" />
        </span>
        <div className="min-w-0">
          {title ? <p className="text-sm font-medium text-foreground">{title}</p> : null}
          {message ? (
            <p className={cn("text-xs leading-relaxed text-muted-foreground", title && "mt-0.5")}>
              {message}
            </p>
          ) : null}
          {countdown ? (
            <p className={cn("text-xs font-medium text-warning", (title || message) && "mt-1")}>
              Provisioning opens in {countdown}.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  )
}
