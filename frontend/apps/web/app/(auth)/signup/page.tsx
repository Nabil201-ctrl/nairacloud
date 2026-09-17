"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ApiError } from "@nairacloud/api-client";
import { api } from "@/lib/api";
import { signupSchema } from "@/lib/validation";
import { AuthLayout } from "@/components/auth-layout";
import { Field, PasswordInput, Submit, inputClass } from "@/components/field";
import { PasswordStrength } from "@/components/password-strength";
import { WarningCircle } from "@phosphor-icons/react";

function SignupForm() {
  const router = useRouter();
  const params = useSearchParams();
  const referralCode = params.get("ref")?.trim() || undefined;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    const parsed = signupSchema.safeParse({ email, password, confirm });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check your input");
      return;
    }
    setPending(true);
    setError("");
    try {
      await api().post("/v1/auth/signup", {
        email,
        password,
        ...(referralCode ? { referralCode } : {}),
      });
      toast.success("Account created — check your inbox for the code");
      router.push(`/verify-email?email=${encodeURIComponent(email)}`);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Signup failed. Please try again.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthLayout
      headline="Deploy your cloud."
      subtext="Developer-first cloud infrastructure priced in Naira."
      formSide="right"
      visualTagline="Your cloud. Built for Nigeria."
    >
      <form
        onSubmit={(e) => void onSubmit(e)}
        className="space-y-4"
        noValidate
      >
        <Field label="Work Email">
          <input
            type="email"
            autoComplete="email"
            required
            className={inputClass}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.ng"
          />
        </Field>

        <div className="space-y-2">
          <label className="block text-[11px] font-medium uppercase tracking-[0.12em] text-muted">
            Password
          </label>
          <PasswordInput
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            placeholder="Min 8 characters"
          />
          <PasswordStrength value={password} />
        </div>

        <div className="space-y-2">
          <label className="block text-[11px] font-medium uppercase tracking-[0.12em] text-muted">
            Confirm password
          </label>
          <PasswordInput
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
            placeholder="Re-enter password"
          />
        </div>

        {error && (
          <div className="flex items-start gap-2.5 rounded-lg border border-danger/20 bg-danger/[0.06] px-3.5 py-2.5 text-[12px] leading-relaxed text-danger">
            <WarningCircle
              size={15}
              weight="fill"
              className="mt-0.5 shrink-0"
            />
            <span>{error}</span>
          </div>
        )}

        <div className="pt-2">
          <Submit pending={pending}>
            <span>Create account</span>
          </Submit>
        </div>

        <p className="text-[11px] leading-relaxed text-muted/65 text-center">
          By creating an account, you agree to our{" "}
          <a
            href="/terms"
            target="_blank"
            rel="noopener noreferrer"
            className="text-muted hover:text-text hover:underline underline-offset-4 transition-colors"
          >
            Terms of Service
          </a>{" "}
          and{" "}
          <a
            href="/privacy"
            target="_blank"
            rel="noopener noreferrer"
            className="text-muted hover:text-text hover:underline underline-offset-4 transition-colors"
          >
            Privacy Policy
          </a>
          .
        </p>

        <div className="pt-2 text-center">
          <p className="text-[12px] text-muted">
            Already have an account?{" "}
            <a
              href="/login"
              className="text-text hover:text-accent transition-colors hover:underline underline-offset-4 font-medium"
            >
              Sign in
            </a>
          </p>
        </div>
      </form>
    </AuthLayout>
  );
}

export default function SignupPage() {
  return (
    <Suspense>
      <SignupForm />
    </Suspense>
  );
}
