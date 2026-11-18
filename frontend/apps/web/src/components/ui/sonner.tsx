"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  CheckmarkCircle02Icon,
  InformationCircleIcon,
  Alert02Icon,
  CancelCircleIcon,
  Loading03Icon,
} from "@hugeicons/core-free-icons"

import { cn } from "@nairacloud/ui"

/**
 * App-wide toasts.
 *
 * Behaviour: slide in from the bottom-right, stay for 5s, manual close button.
 * Colours: success = green, error = red, warning = amber, info = neutral; the
 * tints are mixed from the theme tokens so they work in light and dark.
 */
const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      duration={5000}
      closeButton
      visibleToasts={4}
      gap={10}
      offset={20}
      richColors
      icons={{
        success: (
          <HugeiconsIcon
            icon={CheckmarkCircle02Icon}
            strokeWidth={2}
            className="size-4 text-success"
          />
        ),
        info: (
          <HugeiconsIcon
            icon={InformationCircleIcon}
            strokeWidth={2}
            className="size-4 text-brand-ink"
          />
        ),
        warning: (
          <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} className="size-4 text-warning" />
        ),
        error: (
          <HugeiconsIcon
            icon={CancelCircleIcon}
            strokeWidth={2}
            className="size-4 text-destructive"
          />
        ),
        loading: (
          <HugeiconsIcon
            icon={Loading03Icon}
            strokeWidth={2}
            className="size-4 animate-spin text-text-muted"
          />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",

          // Themed tints instead of sonner's fixed palette.
          "--success-bg": "color-mix(in oklch, var(--success) 14%, var(--popover))",
          "--success-border": "color-mix(in oklch, var(--success) 40%, transparent)",
          "--success-text": "var(--popover-foreground)",
          "--error-bg": "color-mix(in oklch, var(--destructive) 14%, var(--popover))",
          "--error-border": "color-mix(in oklch, var(--destructive) 40%, transparent)",
          "--error-text": "var(--popover-foreground)",
          "--warning-bg": "color-mix(in oklch, var(--warning) 14%, var(--popover))",
          "--warning-border": "color-mix(in oklch, var(--warning) 40%, transparent)",
          "--warning-text": "var(--popover-foreground)",
          "--info-bg": "color-mix(in oklch, var(--brand) 12%, var(--popover))",
          "--info-border": "color-mix(in oklch, var(--brand) 35%, transparent)",
          "--info-text": "var(--popover-foreground)",

          "--width": "22rem",
        } as React.CSSProperties
      }
      toastOptions={{
        closeButtonAriaLabel: "Close notification",
        classNames: {
          toast: cn(
            "cn-toast group/toast items-start gap-3 rounded-xl border px-4 py-3 shadow-lg",
            "backdrop-blur-sm",
          ),
          title: "text-sm font-medium text-text",
          description: "text-xs leading-relaxed text-text-muted",
          actionButton:
            "rounded-md bg-brand px-2.5 py-1 text-xs font-medium text-brand-foreground transition-colors hover:bg-brand/90",
          cancelButton:
            "rounded-md border border-border px-2.5 py-1 text-xs font-medium text-text-muted transition-colors hover:bg-surface-hover hover:text-text",
          closeButton:
            "border-border bg-popover text-text-muted opacity-70 transition-opacity hover:opacity-100 focus-visible:opacity-100",
          success: "border-success/40",
          error: "border-destructive/40",
          warning: "border-warning/40",
          info: "border-brand/40",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
