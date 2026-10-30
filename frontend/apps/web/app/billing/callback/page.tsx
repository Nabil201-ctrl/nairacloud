"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";

/**
 * Paystack checkout redirect target. After payment, Paystack sends the user
 * back here with a `reference`/`trxref` and the `instanceId`. We no longer
 * show an intermediate "Confirming payment" verification page — we redirect
 * straight to the instance dashboard, which polls/reconciles status via its
 * realtime socket and interval refresh.
 */
export default function BillingCallbackPage() {
  const router = useRouter();
  const params = useSearchParams();
  const instanceId =
    params.get("instanceId") ??
    (typeof window !== "undefined" ? sessionStorage.getItem("nc_checkout_instance") : null) ??
    "";

  useEffect(() => {
    if (instanceId) {
      sessionStorage.removeItem("nc_checkout_instance");
      router.replace(`/dashboard/instances/${instanceId}`);
    } else {
      router.replace("/dashboard/instances");
    }
  }, [instanceId, router]);

  return null;
}
