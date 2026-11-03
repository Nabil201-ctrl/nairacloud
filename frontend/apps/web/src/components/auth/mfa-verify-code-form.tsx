"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field, SubmitButton } from "./field";
import { useMfaVerifyCode } from "@/features/auth/session";
import { errorMessage } from "@/lib/errors";

export function MfaVerifyCodeForm() {
  const router = useRouter();
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const mfaVerifyCode = useMfaVerifyCode();

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await mfaVerifyCode.mutateAsync({ token: otp });
      router.push("/dashboard");
    } catch (err) {
      setError(errorMessage(err, "Invalid code. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <Field
        label="Authenticator code"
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
        <SubmitButton loading={loading || mfaVerifyCode.isPending}>Enable MFA</SubmitButton>
      </div>
      <p className="text-center text-xs leading-relaxed text-white/40">
        Skip MFA?{" "}
        <Link href="/dashboard" className="text-white/70 underline-offset-2 hover:underline">
          Go to dashboard
        </Link>
      </p>
    </form>
  );
}
