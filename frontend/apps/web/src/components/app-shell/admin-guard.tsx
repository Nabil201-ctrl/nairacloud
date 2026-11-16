"use client"

import { useEffect, useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { useViewer } from "@/features/auth/session"
import { AccessNotice } from "@/components/shared/access-notice"

export function AdminGuard({ children }: { children: ReactNode }) {
  const router = useRouter()
  const { data: viewer, isLoading } = useViewer()
  const [blocked, setBlocked] = useState(false)

  useEffect(() => {
    if (isLoading) return
    const isAdmin = (viewer as any)?.role === "ADMIN" || (viewer as any)?.role === "SUPPORT"
    if (!isAdmin) {
      setBlocked(true)
      router.replace("/dashboard")
    }
  }, [viewer, isLoading, router])

  if (isLoading) return null
  if (blocked) {
    return (
      <div className="p-6">
        <AccessNotice>
          Admin access required. You do not have permission to view this page. Redirecting to the
          dashboard…
        </AccessNotice>
      </div>
    )
  }
  return <>{children}</>
}
