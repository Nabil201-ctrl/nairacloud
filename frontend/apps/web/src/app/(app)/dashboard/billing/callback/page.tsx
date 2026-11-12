"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { useSearchParams } from "next/navigation"
import { toast } from "sonner"

import { Page, PageHeader } from "@/components/app-shell/page"
import { usePaystackRetry } from "@/features/billing/billing"

export default function CallbackPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const retry = usePaystackRetry()

  const reference = searchParams.get("reference") || searchParams.get("trxref")

  useEffect(() => {
    if (!reference) {
      toast.error("No payment reference found")
      router.push("/dashboard/billing")
      return
    }
    let cancelled = false
    retry
      .mutateAsync(reference)
      .then((res: { status?: string }) => {
        if (cancelled) return
        if (res.status === "SUCCESS") {
          toast.success("Payment verified — provisioning started")
          router.push("/dashboard/instances")
        } else {
          toast.error(`Payment not successful (${res.status})`)
          router.push("/dashboard/instances")
        }
      })
      .catch((err: Error) => {
        if (cancelled) return
        toast.error(err.message || "Payment verification failed")
        router.push("/dashboard/instances")
      })
    return () => {
      cancelled = true
    }
  }, [reference, retry, router])

  return (
    <Page width="wide">
      <PageHeader title="Payment Callback" />
      <div className="flex flex-col items-center justify-center py-20">
        <div className="h-10 w-10 rounded-full border-2 border-brand/30 border-t-brand animate-spin" />
        <p className="mt-4 text-sm text-text-muted">Verifying payment&hellip;</p>
      </div>
    </Page>
  )
}
