"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Field, PasswordField, SubmitButton } from "./field";
import { GoogleButton, OrDivider } from "./google-button";
import { useSignUp } from "@/features/auth/session";
import { errorMessage } from "@/lib/errors";

function strength(pw: string) {
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  return score; // 0–4
}

const LABELS = ["Too short", "Weak", "Okay", "Good", "Strong"];

export function SignupForm({
  googleSignup = false,
  prefillEmail = "",
  prefillName = "",
}: {
  googleSignup?: boolean;
  prefillEmail?: string;
  prefillName?: string;
} = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPopup, setShowPopup] = useState(googleSignup || searchParams.get("google") === "1");
  const score = strength(password);
  const signUp = useSignUp();

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    setLoading(true);
    const form = new FormData(e.currentTarget);
    const name = String(form.get("name"));
    const email = String(form.get("email"));
    try {
      await signUp.mutateAsync({
        email,
        password,
        name,
        legalAcceptances: [
          { documentType: "terms", version: "1.0.0" },
          { documentType: "privacy", version: "1.0.0" },
          { documentType: "acceptable-use", version: "1.0.0" },
          { documentType: "dpa", version: "1.0.0" },
        ],
      });
      router.push(`/verify-email?email=${encodeURIComponent(email)}`);
    } catch (err) {
      setError(errorMessage(err, "Something went wrong. Please try again."));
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
          label="Full name"
          name="name"
          autoComplete="name"
          placeholder="Ada Lovelace"
          required
          defaultValue={prefillName}
        />
        <Field
          label="Work email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          required
          defaultValue={prefillEmail}
        />
        <div>
          <PasswordField
            label="Password"
            name="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          {password && (
            <div className="mt-2.5 flex items-center gap-3">
              <div className="flex flex-1 gap-1.5">
                {[1, 2, 3, 4].map((i) => (
                  <span
                    key={i}
                    className={`h-1 flex-1 rounded-full transition-colors ${
                      i <= score ? "bg-[#86efac]" : "bg-white/10"
                    }`}
                  />
                ))}
              </div>
              <span className="w-16 text-right text-xs text-white/50">
                {LABELS[score]}
              </span>
            </div>
          )}
        </div>

        {showPopup && (
          <div role="alert" className="rounded-lg border border-[#86efac]/30 bg-[#86efac]/10 px-4 py-3 mb-4 text-sm text-[#86efac]">
            You do not have an account yet. Please sign up to continue with Google.
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {error}
          </p>
        )}

        <div className="pt-2">
          <SubmitButton loading={loading || signUp.isPending}>Create account</SubmitButton>
        </div>

        <p className="text-center text-xs leading-relaxed text-white/40">
          By continuing you agree to our{" "}
          <Link href="/terms" className="text-white/70 underline-offset-2 hover:underline">
            Terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="text-white/70 underline-offset-2 hover:underline">
            Privacy Policy
          </Link>
          .
        </p>
      </form>
    </>
  );
}
