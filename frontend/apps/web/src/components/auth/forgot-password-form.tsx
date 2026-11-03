"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Field, PasswordField, SubmitButton } from "./field";
import { useForgotPassword } from "@/features/auth/session";
import { errorMessage } from "@/lib/errors";

export function ForgotPasswordForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const forgotPassword = useForgotPassword();

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await forgotPassword.mutateAsync({ email });
      setSent(true);
    } catch (err) {
      setError(errorMessage(err, "Couldn't send reset email. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <div className="text-center space-y-6">
        <h2 className="text-lg font-semibold text-white">Reset email sent</h2>
        <p className="text-sm text-white/60 max-w-xs mx-auto">
          Check your inbox for a 6-digit code to reset your password.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            href="/verify-email"
            className="flex h-12 w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-white text-[15px] font-semibold text-black transition hover:bg-white/90"
          >
            Enter code
          </Link>
          <Link
            href="/login"
            className="flex h-12 w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-white/10 bg-[#161616] text-[15px] font-medium text-white transition hover:border-white/20"
          >
            Log in instead
          </Link>
        </div>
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
        <SubmitButton loading={loading || forgotPassword.isPending}>Send reset code</SubmitButton>
      </div>
      <p className="text-center text-xs leading-relaxed text-white/40">
        Remember your password?{" "}
        <Link href="/login" className="text-white/70 underline-offset-2 hover:underline">
          Log in
        </Link>
      </p>
    </form>
  );
}
