"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

export const dynamic = "force-dynamic";
import { toast } from "sonner";
import { ApiError } from "@nairacloud/api-client";
import { api } from "@/lib/api";
import { loginSchema } from "@/lib/validation";
import { AuthLayout } from "@/components/auth-layout";
import { Field, PasswordInput, Submit, inputClass } from "@/components/field";
import { TurnstileWidget } from "@/components/turnstile-widget";
import { GoogleSignInButton } from "@/components/google-signin-button";
import { WarningCircle } from "@phosphor-icons/react";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!loginSchema.safeParse({ email, password }).success) {
      setError("Please enter a valid email and your password");
      return;
    }
    if (!turnstileToken) {
      setError("Please complete the verification challenge");
      return;
    }
    setPending(true);
    setError("");

    try {
      const result = await api().post<{
        user?: { onboardingComplete?: boolean };
        onboardingComplete?: boolean;
        mfaRequired?: boolean;
      }>("/v1/auth/login", { email, password, turnstileToken });
      toast.success("Welcome back to NairaCloud");
      // Full navigation so middleware sees the new httpOnly cookies immediately.
      // Skip the dashboard→onboarding bounce when the wizard is still required.
      const onboarded =
        result?.onboardingComplete === true ||
        result?.user?.onboardingComplete === true;
      window.location.assign(onboarded ? "/dashboard" : "/onboarding");
      return;
    } catch (err) {
      if (err instanceof ApiError && err.code === "EMAIL_UNVERIFIED") {
        window.location.assign(`/verify-email?email=${encodeURIComponent(email)}`);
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
        className="space-y-4"
        noValidate
      >
        <div className="pt-2 space-y-2">
          <GoogleSignInButton disabled={!turnstileToken} />
          <p className="text-[11px] text-text-muted text-center">
            Or continue with email below
          </p>
        </div>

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

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="block text-[13px] font-medium text-text-muted">
              Password
            </label>
            <a
              href="/forgot-password"
              className="text-[12px] text-accent transition-colors hover:text-accent-hover"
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

        <div className="pt-2 space-y-2">
          <TurnstileWidget
            siteKey={process.env.NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY!}
            onVerify={setTurnstileToken}
            onError={(msg) => setError(`Verification error: ${msg}`)}
          />
          {!turnstileToken && (
            <div className="flex items-start gap-2.5 rounded-sm border border-info/25 bg-info/5 px-3.5 py-2 text-[12px] text-info">
              Complete the verification challenge above to continue.
            </div>
          )}
        </div>

        {error && (
          <div className="flex items-start gap-2.5 rounded-sm border border-danger/25 bg-danger/5 px-3.5 py-2.5 text-[12px] leading-relaxed text-danger">
            <WarningCircle
              size={15}
              weight="fill"
              className="mt-0.5 shrink-0"
            />
            <span>{error}</span>
          </div>
        )}

        <Suspense fallback={null}>
          <OAuthUrlError />
        </Suspense>

        <div className="pt-1">
          <Submit pending={pending} disabled={!turnstileToken}>
            <span>Sign in</span>
          </Submit>
        </div>

        <div className="pt-2 text-center">
          <p className="text-[13px] text-text-muted">
            New to NairaCloud?{" "}
            <a
              href="/signup"
              className="font-medium text-accent transition-colors hover:text-accent-hover"
            >
              Create an account
            </a>
          </p>
        </div>

        <p className="text-center text-[12px] leading-relaxed text-text-muted">
          By continuing, you agree to our{" "}
          <a
            href="/terms"
            target="_blank"
            rel="noopener noreferrer"
            className="text-text-secondary transition-colors hover:text-text"
          >
            Terms of Service
          </a>{" "}
          and{" "}
          <a
            href="/privacy"
            target="_blank"
            rel="noopener noreferrer"
            className="text-text-secondary transition-colors hover:text-text"
          >
            Privacy Policy
          </a>
          .
        </p>
      </form>
    </AuthLayout>
  );
}

function OAuthUrlError() {
  const searchParams = useSearchParams();
  const [error, setError] = useState("");

  useEffect(() => {
    if (searchParams.get("error")) {
      setError("OAuth sign-in failed. Please try again.");
    }
  }, [searchParams]);

  if (!error) return null;

  return (
    <div className="flex items-start gap-2.5 rounded-sm border border-danger/25 bg-danger/5 px-3.5 py-2.5 text-[12px] leading-relaxed text-danger">
      <WarningCircle size={15} weight="fill" className="mt-0.5 shrink-0" />
      <span>{error}</span>
    </div>
  );
}
