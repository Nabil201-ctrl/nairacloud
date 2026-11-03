"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field, PasswordField, SubmitButton } from "./field";
import { useResetPassword } from "@/features/auth/session";
import { errorMessage } from "@/lib/errors";

export function ResetPasswordForm() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const resetPassword = useResetPassword();

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords don't match.");
      return;
    }
    setLoading(true);
    try {
      await resetPassword.mutateAsync({ token, password });
      router.push("/login");
    } catch (err) {
      setError(errorMessage(err, "Invalid or expired reset token. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <Field
        label="Reset code"
        name="token"
        placeholder="123456"
        value={token}
        onChange={(e) => setToken(e.target.value)}
        required
      />
      <PasswordField
        label="New password"
        name="password"
        autoComplete="new-password"
        placeholder="At least 8 characters"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
      />
      <PasswordField
        label="Confirm new password"
        name="confirmPassword"
        autoComplete="new-password"
        placeholder="Type it again"
        value={confirmPassword}
        onChange={(e) => setConfirmPassword(e.target.value)}
        required
      />
      {error && (
        <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {error}
        </p>
      )}
      <div className="pt-2">
        <SubmitButton loading={loading || resetPassword.isPending}>Reset password</SubmitButton>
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
