"use client"

import { useEffect, useState, type ReactNode } from "react"

import { ensureFreshSession } from "@/lib/api-client"

/**
 * Rotate the access JWT before dashboard queries fire. The access cookie can
 * outlive its JWT (maxAge follows the refresh session); without a warm refresh,
 * the first /v1/instances call 401s and the UI looks empty.
 */
export function SessionWarmup({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const ok = await ensureFreshSession()
      if (cancelled) return
      if (!ok) {
        const next = window.location.pathname + window.location.search
        window.location.assign(`/login?next=${encodeURIComponent(next)}`)
        return
      }
      setReady(true)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  if (!ready) {
    return (
      <div className="flex flex-1 items-center justify-center p-8 text-sm text-muted-foreground">
        Restoring session…
      </div>
    )
  }

  return children
}
