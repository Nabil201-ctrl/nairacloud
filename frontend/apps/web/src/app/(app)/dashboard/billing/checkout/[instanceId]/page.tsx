"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { useParams } from "next/navigation"
import { toast } from "sonner"

import { Page, PageHeader } from "@/components/app-shell/page"
import { useCheckout, type CheckoutInput } from "@/features/billing/billing"

export default function CheckoutPage() {
  const { instanceId } = useParams<{ instanceId: string }>()
  const router = useRouter()
  const checkout = useCheckout()

  useEffect(() => {
    if (!instanceId) return
    let cancelled = false
    checkout
      .mutateAsync({ instanceId } as CheckoutInput)
      .then((res: { authorization_url?: string }) => {
        if (cancelled) return
        if (res.authorization_url) {
          window.location.href = res.authorization_url
        } else {
          toast.error("Checkout URL not returned")
          router.push("/dashboard/instances")
        }
      })
      .catch((err: Error) => {
        if (cancelled) return
        toast.error(err.message || "Checkout failed")
        router.push("/dashboard/instances")
      })
    return () => {
      cancelled = true
    }
  }, [instanceId, checkout, router])

  return (
    <Page width="wide">
      <PageHeader title="Checkout" />
      <div className="flex flex-col items-center justify-center py-20">
        <div className="h-10 w-10 rounded-full border-2 border-brand/30 border-t-brand animate-spin" />
        <p className="mt-4 text-sm text-text-muted">Redirecting to Paystack&hellip;</p>
      </div>
    </Page>
  )
}
