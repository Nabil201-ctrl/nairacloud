"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ApiError } from "@nairacloud/api-client";
import { api } from "@/lib/api";
import { loginSchema } from "@/lib/validation";
import { AuthCard } from "@/components/auth-card";
import { Field, PasswordInput, Submit, inputClass } from "@/components/field";
import { WarningCircle, ArrowRight } from "@phosphor-icons/react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!loginSchema.safeParse({ email, password }).success) {
      setError("Please enter a valid email and your password");
      return;
    }
    setPending(true);
    setError("");

    try {
      await api().post("/v1/auth/login", { email, password });
      toast.success("Welcome back to NairaCloud");
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError && err.code === "EMAIL_UNVERIFIED") {
        router.push(`/verify-email?email=${encodeURIComponent(email)}`);
        return;
      }
      setError(
        err instanceof ApiError
          ? err.message
          : "Invalid credentials. Please try again.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthCard
      title="Welcome back"
      sub="Sign in to manage your cloud infrastructure."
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
          <div className="flex items-center justify-between">
            <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-white/40">
              Password
            </label>
            <a
              href="/forgot-password"
              className="text-[11px] text-white/30 transition-colors hover:text-accent"
            >
              Forgot?
            </a>
          </div>
          <PasswordInput
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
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
            <span>Sign in</span>
            <ArrowRight size={15} weight="bold" />
          </Submit>
        </div>

        {/* Divider */}
        <div className="relative py-1">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-white/[0.06]" />
          </div>
        </div>

        <p className="text-center text-[12px] text-white/35">
          New to NairaCloud?{" "}
          <a
            href="/signup"
            className="font-medium text-accent transition-colors hover:text-accent/80"
          >
            Create an account
          </a>
        </p>
      </form>
    </AuthCard>
  );
}
