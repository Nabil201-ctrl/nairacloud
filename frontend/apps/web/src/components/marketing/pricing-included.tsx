"use client"

import { useId, useState } from "react"
import { CaretDown, Check } from "@phosphor-icons/react"
import { cn } from "@nairacloud/ui"

/**
 * Collapsible "What's included" list. A native <details> cannot animate its
 * height reliably, so this uses a button + grid-rows transition: the row track
 * goes 0fr -> 1fr, which browsers interpolate for a smooth, content-sized
 * reveal (the content stays mounted, so nothing pops in mid-animation).
 */
export function PricingIncluded({
  items,
  label = "What\u2019s included",
  accent = "brand",
  className,
}: {
  items: string[]
  label?: string
  accent?: "brand" | "success"
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const panelId = useId()

  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-border/60 bg-surface/70 transition-colors",
        open && "border-border",
        className,
      )}
    >
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={panelId}
        className={cn(
          "flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-medium",
          "text-text-muted transition-colors hover:bg-surface-hover hover:text-text",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
          open && "text-text",
        )}
      >
        <span>{label}</span>
        <CaretDown
          weight="bold"
          className={cn(
            "h-3.5 w-3.5 shrink-0 transition-transform duration-300 ease-out",
            open && "rotate-180",
          )}
          aria-hidden
        />
      </button>

      <div
        id={panelId}
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-300 ease-out",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
        )}
      >
        <ul className="min-h-0 overflow-hidden px-3.5 pb-3">
          {items.map((item) => (
            <li key={item} className="flex items-start gap-2 pt-2 text-sm text-text-secondary">
              <span
                className={cn(
                  "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full",
                  accent === "success" ? "bg-success/20" : "bg-brand/20",
                )}
              >
                <Check
                  weight="bold"
                  className={cn(
                    "h-2.5 w-2.5",
                    accent === "success" ? "text-success" : "text-brand-ink",
                  )}
                  aria-hidden
                />
              </span>
              <span className="min-w-0 leading-snug">{item}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
