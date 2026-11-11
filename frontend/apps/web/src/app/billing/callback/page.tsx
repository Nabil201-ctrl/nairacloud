"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { Page } from "@/components/app-shell/page"
import { useVerifyCheckout } from "@/features/billing/billing"
import { notifyError } from "@/lib/notify-error"

export default function BillingCallbackPage() {
  const router = useRouter()
  const verify = useVerifyCheckout()
  const started = useRef(false)
  const [message, setMessage] = useState("Confirming your payment…")

  useEffect(() => {
    if (started.current) return
    started.current = true

    const params = new URLSearchParams(window.location.search)
    const reference = params.get("reference") ?? params.get("trxref")
    if (!reference) {
      setMessage("We couldn't find a payment reference. Taking you back to your instances…")
      router.replace("/dashboard/instances")
      return
    }

    verify
      .mutateAsync(reference)
      .then(() => {
        toast.success("Payment received — provisioning your instance")
        router.replace("/dashboard/instances")
      })
      .catch((err) => {
        notifyError(err, "We couldn't confirm the payment yet. It will retry automatically.")
        router.replace("/dashboard/instances")
      })
  }, [router, verify])

  return (
    <Page width="narrow">
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-24 text-center">
        <p className="text-sm font-medium text-text">{message}</p>
        <p className="text-xs text-text-muted">
          This only takes a moment. Keep this page open while we verify with Paystack.
        </p>
      </div>
    </Page>
  )
}
