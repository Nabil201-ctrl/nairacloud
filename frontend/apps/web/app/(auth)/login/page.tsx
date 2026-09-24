"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ApiError } from "@nairacloud/api-client";
import { api } from "@/lib/api";
import { loginSchema } from "@/lib/validation";
import { AuthLayout } from "@/components/auth-layout";
import { Field, PasswordInput, Submit, inputClass } from "@/components/field";
import { WarningCircle } from "@phosphor-icons/react";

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
    <AuthLayout
      headline="Welcome back."
      subtext="Sign in to manage your cloud infrastructure."
      formSide="left"
      visualTagline="Your cloud. Built for Nigeria."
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
            <label className="block text-[11px] font-medium uppercase tracking-[0.12em] text-muted">
              Password
            </label>
            <a
              href="/forgot-password"
              className="text-[12px] text-muted transition-colors hover:text-text hover:underline underline-offset-4"
            >
              Forgot password?
            </a>
          </div>
          <PasswordInput
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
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
            <span>Sign in</span>
          </Submit>
        </div>

        <div className="pt-3 text-center">
          <p className="text-[12px] text-muted">
            New to NairaCloud?{" "}
            <a
              href="/signup"
              className="text-text hover:text-accent transition-colors hover:underline underline-offset-4 font-medium"
            >
              Create an account
            </a>
          </p>
        </div>

        <p className="text-[11px] leading-relaxed text-muted/65 text-center">
          By continuing, you agree to our{" "}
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
      </form>
    </AuthLayout>
  );
}
