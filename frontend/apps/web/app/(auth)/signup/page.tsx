"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ApiError } from "@nairacloud/api-client";
import { api } from "@/lib/api";
import { signupSchema } from "@/lib/validation";
import { AuthCard } from "@/components/auth-card";
import { Field, PasswordInput, Submit, inputClass } from "@/components/field";
import { PasswordStrength } from "@/components/password-strength";
import { WarningCircle, ArrowRight } from "@phosphor-icons/react";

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
      toast.success("Account created \u2014 check your inbox for the code");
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
    <AuthCard
      title="Create your account"
      sub="Deploy cloud infrastructure priced in Naira."
      badge="FREE TIER AVAILABLE"
    >
      <form
        onSubmit={(e) => void onSubmit(e)}
        className="space-y-5"
        noValidate
      >
        <Field label="Email">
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
          <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-white/40">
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
          <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-white/40">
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
          <div className="flex items-start gap-2.5 rounded-lg border border-red-500/20 bg-red-500/[0.06] px-3.5 py-3 text-[12px] leading-relaxed text-red-400">
            <WarningCircle
              size={15}
              weight="fill"
              className="mt-0.5 shrink-0"
            />
            <span>{error}</span>
          </div>
        )}

        <div className="pt-1">
          <Submit pending={pending}>
            <span>Create account</span>
            <ArrowRight size={15} weight="bold" />
          </Submit>
        </div>

        <div className="relative py-1">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-white/[0.06]" />
          </div>
        </div>

        <p className="text-center text-[12px] text-white/35">
          Already have an account?{" "}
          <a
            href="/login"
            className="font-medium text-accent transition-colors hover:text-accent/80"
          >
            Sign in
          </a>
        </p>
      </form>
    </AuthCard>
  );
}

export default function SignupPage() {
  return (
    <Suspense>
      <SignupForm />
    </Suspense>
  );
}
