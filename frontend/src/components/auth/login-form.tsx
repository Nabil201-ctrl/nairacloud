"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Field, PasswordField, SubmitButton } from "./field";
import { GoogleButton, OrDivider } from "./google-button";
import { useSignIn, useGoogleSignIn } from "@/features/auth/session";
import { errorMessage } from "@/lib/errors";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const signIn = useSignIn();
  const googleSignIn = useGoogleSignIn();

  async function handleGoogleCredential(credential: string) {
    setError("");
    setLoading(true);
    try {
      await googleSignIn.mutateAsync({ credential });
      router.push(searchParams.get("callbackUrl") ?? "/dashboard");
    } catch (err) {
      setError(errorMessage(err, "Google sign-in failed. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    try {
      await signIn.mutateAsync({ email, password });
      router.push(searchParams.get("callbackUrl") ?? "/dashboard");
    } catch (err) {
      setError(errorMessage(err, "Invalid email or password."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <GoogleButton onCredential={handleGoogleCredential} disabled={loading || googleSignIn.isPending} />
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
              className="text-xs text-white/50 transition hover:text-[#ff7a4d]"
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
