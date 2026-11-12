"use client"

import { Icon } from "@/components/shared/icon"
import { cn } from "@/lib/utils"
import { useProvisioningNotice } from "@/features/settings/public-settings"

type ProvisioningNoticeProps = {
  /** Extra classes for the notice card. */
  className?: string
  /** Optional outer layout (width, padding) — collapses with the notice. */
  containerClassName?: string
}

/**
 * Admin-controlled launch banner. It is rendered by every customer page group
 * (dashboard, auth and marketing). While enabled it also pauses provisioning.
 */
export function ProvisioningNotice({ className, containerClassName }: ProvisioningNoticeProps) {
  const { show, title, message } = useProvisioningNotice()

  if (!show) return null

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
        </div>
      </div>
    </div>
  )
}
