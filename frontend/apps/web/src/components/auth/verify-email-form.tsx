"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Field, SubmitButton } from "./field";
import { useVerifyEmail, useResendVerification } from "@/features/auth/session";
import { errorMessage } from "@/lib/errors";

export function VerifyEmailForm({
  initialToken,
  initialEmail,
}: {
  initialToken?: string;
  initialEmail?: string;
}) {
  const router = useRouter();
  const [email, setEmail] = useState(initialEmail ?? "");
  const [token, setToken] = useState(initialToken ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const verifyEmail = useVerifyEmail()
  const resendVerification = useResendVerification()
  const autoVerified = useRef(false)

  async function verify(tokenValue: string) {
    setError("");
    setLoading(true);
    try {
      const result = await verifyEmail.mutateAsync({ token: tokenValue })
      router.push(result.onboardingComplete ? "/dashboard" : "/onboarding")
    } catch (err) {
      setError(errorMessage(err, "Invalid or expired verification link. Please request a new one."));
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await verify(token);
  }

  // A token in the URL means the user clicked the email link — verify it
  // automatically instead of making them press a button.
  useEffect(() => {
    if (!initialToken || autoVerified.current) return
    autoVerified.current = true
    void verify(initialToken)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialToken])

  async function handleResend(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await resendVerification.mutateAsync({ email })
    } catch (err) {
      setError(errorMessage(err, "Couldn't resend link. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  const hasToken = Boolean(token);

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {hasToken ? (
        <>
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
          <div className="pt-2">
            <SubmitButton loading={loading || verifyEmail.isPending}>Verify email</SubmitButton>
          </div>
          <p className="text-center text-xs text-white/50">
            Didn't receive a link?{" "}
            <Link href="/resend-verification" className="text-white underline-offset-2 hover:underline">
              Resend link
            </Link>
          </p>
        </>
      ) : (
        <>
          <Field
            label="Email address"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          {error && (
            <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
              {error}
            </p>
          )}
          <div className="pt-2">
            <SubmitButton loading={loading || resendVerification.isPending}>Send verification link</SubmitButton>
          </div>
        </>
      )}
      <p className="text-center text-xs leading-relaxed text-white/40">
        Already verified?{" "}
        <Link href="/login" className="text-white/70 underline-offset-2 hover:underline">
          Log in
        </Link>
      </p>
    </form>
  );
}
