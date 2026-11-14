"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Field, SubmitButton } from "./field";
import { useVerifyEmail } from "@/features/auth/session";
import { errorMessage } from "@/lib/errors";

export function VerifyEmailForm({
  initialToken,
}: {
  initialToken?: string;
}) {
  const router = useRouter();
  const [token, setToken] = useState(initialToken ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const verifyEmail = useVerifyEmail()
  const autoVerified = useRef(false)

  function complete(result: { onboardingComplete?: boolean }) {
    router.push(result.onboardingComplete ? "/dashboard" : "/onboarding")
  }

  async function verifyToken(tokenValue: string) {
    setError("");
    setLoading(true);
    try {
      complete(await verifyEmail.mutateAsync({ token: tokenValue }))
    } catch (err) {
      setError(errorMessage(err, "Invalid or expired verification link. Please request a new one."));
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await verifyToken(token);
  }

  // A token in the URL means the user clicked the email link — verify it
  // automatically instead of making them press a button.
  useEffect(() => {
    if (!initialToken || autoVerified.current) return
    autoVerified.current = true
    void verifyToken(initialToken)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialToken])

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <Field
        label="Verification token"
        name="token"
        value={token}
        readOnly
        required
      />
      {error && (
        <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {error}
        </p>
      )}
      {sent && (
        <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
          A new verification link was sent.
        </p>
      )}
      <div className="pt-2">
        <SubmitButton loading={loading || verifyEmail.isPending}>Verify email</SubmitButton>
      </div>
      <p className="text-center text-xs text-white/50">
        Didn't receive a link?{" "}
        <Link href="/resend-verification" className="text-white underline-offset-2 hover:underline">
          Resend link
        </Link>
      </p>
      <p className="text-center text-xs leading-relaxed text-white/40">
        Already verified?{" "}
        <Link href="/login" className="text-white/70 underline-offset-2 hover:underline">
          Log in
        </Link>
      </p>
    </form>
  );
}
