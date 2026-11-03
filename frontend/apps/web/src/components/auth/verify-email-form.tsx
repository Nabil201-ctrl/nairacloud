"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field, SubmitButton } from "./field";
import { useVerifyEmail, useResendVerification } from "@/features/auth/session";
import { errorMessage } from "@/lib/errors";

export function VerifyEmailForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [step, setStep] = useState<"email" | "otp">("email");
  const verifyEmail = useVerifyEmail()
  const resendVerification = useResendVerification()

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (step === "email") {
        await resendVerification.mutateAsync({ email })
        setStep("otp")
      } else {
        await verifyEmail.mutateAsync({ email, otp })
        router.push("/dashboard")
      }
    } catch (err) {
      setError(errorMessage(err, "Invalid code. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {step === "email" ? (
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
          <div className="pt-2">
            <SubmitButton loading={loading || verifyEmail.isPending}>Send code</SubmitButton>
          </div>
        </>
      ) : (
        <>
          <Field
            label="Verification code"
            name="otp"
            placeholder="123456"
            maxLength={6}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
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
            Didn't receive a code?{" "}
            <Link href="/resend-verification" className="text-white underline-offset-2 hover:underline">
              Resend
            </Link>
          </p>
        </>
      )}
      {step === "email" && email && (
        <button
          type="button"
          onClick={() => setStep("otp")}
          className="w-full py-3 rounded-full bg-white/10 border border-white/10 text-xs font-medium text-white transition hover:bg-white/20"
        >
          I already have a code
        </button>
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
