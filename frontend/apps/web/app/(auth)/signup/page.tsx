"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ApiError } from "@nairacloud/api-client";
import { api } from "@/lib/api";
import { signupSchema } from "@/lib/validation";
import { AuthLayout } from "@/components/auth-layout";
import { Field, PasswordInput, Submit, inputClass } from "@/components/field";
import { PasswordStrength } from "@/components/password-strength";
import { TurnstileWidget } from "@/components/turnstile-widget";
import { GoogleSignInButton } from "@/components/google-signin-button";
import { WarningCircle } from "@phosphor-icons/react";

function SignupForm() {
  const params = useSearchParams();
  const referralCode = params.get("ref")?.trim() || undefined;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);

  async function onSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    const parsed = signupSchema.safeParse({ email, password, confirm });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check your input");
      return;
    }
    if (!acceptedTerms || !acceptedPrivacy) {
      setError("You must accept the Terms of Service and Privacy Policy");
      return;
    }
    if (!turnstileToken) {
      setError("Please complete the verification challenge");
      return;
    }
    setPending(true);
    setError("");
    try {
      await api().post("/v1/auth/signup", {
        email,
        password,
        turnstileToken,
        legalAcceptances: [
          { documentType: "terms", version: "1.0.0" },
          { documentType: "privacy", version: "1.0.0" },
        ],
        ...(referralCode ? { referralCode } : {}),
      });
      toast.success("Account created");
      // Signup does not set a session cookie — verify-email is public and
      // issues cookies after OTP. /onboarding requires auth and would bounce
      // straight back to /login.
      window.location.assign(`/verify-email?email=${encodeURIComponent(email)}`);
      return;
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
      subtext="Developer-first cloud infrastructure priced in naira."
      formSide="right"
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

        <div className="space-y-1.5">
          <label className="block text-[13px] font-medium text-text-muted">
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

        <div className="space-y-1.5">
          <label className="block text-[13px] font-medium text-text-muted">
            Confirm password
          </label>
          <PasswordInput
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
            placeholder="Re-enter password"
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

        <div className="space-y-2 pt-1">
          <label className="flex cursor-pointer items-start gap-2 text-[12px] text-text-muted">
            <input
              type="checkbox"
              checked={acceptedTerms}
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-accent"
            />
            <span>
              I agree to the{" "}
              <a
                href="/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent hover:text-accent-hover"
              >
                Terms of Service
              </a>
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-2 text-[12px] text-text-muted">
            <input
              type="checkbox"
              checked={acceptedPrivacy}
              onChange={(e) => setAcceptedPrivacy(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-accent"
            />
            <span>
              I agree to the{" "}
              <a
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent hover:text-accent-hover"
              >
                Privacy Policy
              </a>
            </span>
          </label>
        </div>

        <div className="pt-1">
          <Submit pending={pending} disabled={!turnstileToken}>
            <span>Create account</span>
          </Submit>
        </div>

        <p className="text-center text-[12px] leading-relaxed text-text-muted">
          By creating an account, you agree to our{" "}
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

        <div className="pt-1 text-center">
          <p className="text-[13px] text-text-muted">
            Already have an account?{" "}
            <a
              href="/login"
              className="font-medium text-accent transition-colors hover:text-accent-hover"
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
