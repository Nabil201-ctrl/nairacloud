"use client";

import Link from "next/link";
import { useState } from "react";
import { Field, SubmitButton } from "./field";
import { useResendVerification } from "@/features/auth/session";
import { errorMessage } from "@/lib/errors";

export function ResendVerificationForm() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const resendVerification = useResendVerification();

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await resendVerification.mutateAsync({ email });
      setSent(true);
    } catch (err) {
      setError(errorMessage(err, "Couldn't resend link. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <div className="text-center space-y-6">
        <h2 className="text-lg font-semibold text-white">Verification link sent</h2>
        <p className="text-sm text-white/60 max-w-xs mx-auto">
          Check your inbox for a new verification link.
        </p>
        <Link
          href="/verify-email"
          className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-white text-[15px] font-semibold text-black transition hover:bg-white/90"
        >
          Verify email
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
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
        <SubmitButton loading={loading || resendVerification.isPending}>Resend link</SubmitButton>
      </div>
      <p className="text-center text-xs leading-relaxed text-white/40">
        Already have a link?{" "}
        <Link href="/verify-email" className="text-white/70 underline-offset-2 hover:underline">
          Verify email
        </Link>
      </p>
    </form>
  );
}
