"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { PasswordField, SubmitButton } from "./field";
import { useResetPassword } from "@/features/auth/session";
import { errorMessage } from "@/lib/errors";

export function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const resetPassword = useResetPassword();

  const token = searchParams.get("token") ?? "";
  const SYMBOL_RE = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    if (!token) {
      setError("No reset token found in the link. Please request a new reset link.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password) || !SYMBOL_RE.test(password)) {
      setError("Password must contain at least one letter, one number and one symbol.");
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
      {!token && (
        <p role="alert" className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
          No reset token found in the link. Please request a new reset link.
        </p>
      )}
      <PasswordField
        label="New password"
        name="password"
        autoComplete="new-password"
        placeholder="At least 8 characters"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
        disabled={!token}
      />
      <PasswordField
        label="Confirm new password"
        name="confirmPassword"
        autoComplete="new-password"
        placeholder="Type it again"
        value={confirmPassword}
        onChange={(e) => setConfirmPassword(e.target.value)}
        required
        disabled={!token}
      />
      {error && (
        <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {error}
        </p>
      )}
      <div className="pt-2">
        <SubmitButton loading={loading || resetPassword.isPending}>
          Reset password
        </SubmitButton>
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
