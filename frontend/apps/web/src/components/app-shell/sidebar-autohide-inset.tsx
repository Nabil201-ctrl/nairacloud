"use client"

import type { ReactNode } from "react"

import { SidebarInset, useSidebar } from "@/components/ui/sidebar"

/** Main panel: pointer here collapses the desktop sidebar (expand on sidebar hover). */
export function SidebarAutohideInset({ className, children }: { className?: string; children: ReactNode }) {
  const { setOpen, isMobile } = useSidebar()

  return (
    <SidebarInset
      className={className}
      onMouseEnter={() => {
        if (!isMobile) setOpen(false)
      }}
    >
      {children}
    </SidebarInset>
  )
}
