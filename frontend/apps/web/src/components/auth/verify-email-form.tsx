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
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const verifyEmail = useVerifyEmail()
  const resendVerification = useResendVerification()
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

  async function verifyCode() {
    setError("");
    setLoading(true);
    try {
      complete(await verifyEmail.mutateAsync({ email: email.trim(), otp: otp.trim() }))
    } catch (err) {
      setError(errorMessage(err, "Invalid or expired verification code. Please request a new one."));
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (token) {
      await verifyToken(token);
    } else {
      await verifyCode();
    }
  }

  // A token in the URL means the user clicked the email link — verify it
  // automatically instead of making them press a button.
  useEffect(() => {
    if (!initialToken || autoVerified.current) return
    autoVerified.current = true
    void verifyToken(initialToken)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialToken])

  async function handleResend() {
    setError("");
    setSent(false);
    setLoading(true);
    try {
      await resendVerification.mutateAsync({ email: email.trim() });
      setSent(true);
    } catch (err) {
      setError(errorMessage(err, "Couldn't resend. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  const hasToken = Boolean(token);

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {hasToken ? (
        <Field
          label="Verification token"
          name="token"
          value={token}
          readOnly
          required
        />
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
          <Field
            label="Verification code"
            name="otp"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="123456"
            maxLength={6}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
            required
          />
        </>
      )}
      {error && (
        <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {error}
        </p>
      )}
      {sent && (
        <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
          A new verification email was sent.
        </p>
      )}
      <div className="pt-2">
        <SubmitButton loading={loading || verifyEmail.isPending}>Verify email</SubmitButton>
      </div>
      {!hasToken && (
        <p className="text-center text-xs text-white/50">
          Didn't receive it?{" "}
          <button
            type="button"
            onClick={handleResend}
            disabled={loading || resendVerification.isPending}
            className="font-medium text-white underline-offset-2 hover:underline disabled:opacity-60"
          >
            Resend code
          </button>
        </p>
      )}
      {hasToken && (
        <p className="text-center text-xs text-white/50">
          Didn't receive a link?{" "}
          <Link href="/resend-verification" className="text-white underline-offset-2 hover:underline">
            Resend link
          </Link>
        </p>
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
