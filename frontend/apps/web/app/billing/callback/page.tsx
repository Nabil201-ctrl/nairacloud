"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";

function BillingCallbackInner() {
  const router = useRouter();
  const params = useSearchParams();
  const reference = params.get("reference") ?? params.get("trxref") ?? "";
  const instanceId =
    params.get("instanceId") ??
    (typeof window !== "undefined" ? sessionStorage.getItem("nc_checkout_instance") : null) ??
    "";

  useEffect(() => {
    if (reference) {
      sessionStorage.setItem("nc_checkout_reference", reference);
    }
    if (instanceId) {
      sessionStorage.removeItem("nc_checkout_instance");
      router.replace(`/dashboard/instances/${instanceId}`);
    } else {
      router.replace("/dashboard/instances");
    }
  }, [reference, instanceId, router]);

  return null;
}

/**
 * Paystack checkout redirect target. After Paystack checkout, Paystack sends
 * the user back here with a `reference`/`trxref` and optional `instanceId`.
 * We store the payment reference so the instance page can verify payment
 * immediately on load, then redirect straight to the instance dashboard
 * (no intermediate "Confirming payment" polling page).
 */
export default function BillingCallbackPage() {
  return (
    <Suspense fallback={<main className="p-10 text-center text-sm text-text-muted">Loading…</main>}>
      <BillingCallbackInner />
    </Suspense>
  );
}
