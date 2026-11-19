"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Field, PasswordField, SubmitButton } from "./field";
import { GoogleButton, OrDivider } from "./google-button";
import { useSignIn } from "@/features/auth/session";
import { ApiError } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";

export function LoginForm() {
  const searchParams = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const signIn = useSignIn();

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    try {
      await signIn.mutateAsync({ email, password });
      // Hard nav so middleware/layout see the new httpOnly cookies.
      const next = searchParams.get("next") ?? searchParams.get("callbackUrl") ?? "/dashboard";
      window.location.assign(next.startsWith("/") ? next : "/dashboard");
    } catch (err) {
      if (err instanceof ApiError && err.code === "EMAIL_UNVERIFIED") {
        window.location.assign(`/verify-email?email=${encodeURIComponent(email)}`);
        return;
      }
      setError(errorMessage(err, "Invalid email or password."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <GoogleButton disabled={loading} />
      <OrDivider />

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          required
        />
        <PasswordField
          label="Password"
          name="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          required
          labelAside={
            <Link
              href="/forgot-password"
              className="text-xs text-muted-foreground transition hover:text-foreground"
            >
              Forgot password?
            </Link>
          }
        />

        {error && (
          <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {error}
          </p>
        )}

        <div className="pt-2">
          <SubmitButton loading={loading || signIn.isPending}>Log in</SubmitButton>
        </div>
      </form>
    </>
  );
}
