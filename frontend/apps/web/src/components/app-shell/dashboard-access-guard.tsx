"use client"

import { useEffect, useState, type ReactNode } from "react"
import { usePathname, useRouter } from "next/navigation"
import { useDashboardAccess } from "@/features/settings/public-settings"
import { AccessNotice } from "@/components/shared/access-notice"

const routes: [string, string][] = [
  ["/dashboard/instances/new", "instances.create"],
  ["/dashboard/instances", "instances"], ["/dashboard/migrations", "migrations"],
  ["/dashboard/ssh-keys", "ssh-keys"], ["/dashboard/api-keys", "api-keys"],
  ["/dashboard/billing", "billing"], ["/dashboard/support", "support"],
  ["/dashboard/referrals", "referrals"], ["/dashboard/usage", "usage"],
  ["/dashboard/settings", "settings"],
]

export function DashboardAccessGuard({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const access = useDashboardAccess()
  const disabled = routes.find(([prefix, id]) => (pathname === prefix || pathname.startsWith(`${prefix}/`)) && !access.pageEnabled(id))
  const disabledPage = disabled?.[1]
  const [showNotice, setShowNotice] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(3)
  useEffect(() => {
    if (!disabledPage) return
    setShowNotice(true)
    setSecondsLeft(3)
    const startedAt = Date.now()
    const tick = () => {
      const remaining = Math.max(0, 3000 - (Date.now() - startedAt))
      setSecondsLeft(Math.ceil(remaining / 1000))
      if (remaining === 0) router.replace("/dashboard")
    }
    const timer = setInterval(tick, 100)
    return () => clearInterval(timer)
  }, [disabledPage, pathname, router])
  return disabledPage ? (showNotice ? <div className="p-6"><AccessNotice>This page is currently unavailable. An administrator has temporarily disabled access. Redirecting to the dashboard in {secondsLeft} {secondsLeft === 1 ? "second" : "seconds"}.</AccessNotice></div> : null) : children
}
