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

    // Demo Accounts Bypass
    if (["admin@nairacloud.ng", "dev@nairacloud.ng", "viewer@nairacloud.ng"].includes(email)) {
      setTimeout(() => {
        document.cookie = "nc_access=demo-mock-token; path=/; max-age=86400; samesite=lax";
        document.cookie = "nc_onboarded=1; path=/; max-age=86400; samesite=lax";
        toast.success(`Welcome to the demo, ${email.split('@')[0]}!`);
        router.push("/dashboard");
        router.refresh();
      }, 600); // slight delay for realism
      return;
    }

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

        {/* Demo credentials */}
        <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-4">
          <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.15em] text-white/25">
            Demo Accounts
          </p>
          <div className="space-y-2">
            {[
              { label: "Admin", email: "admin@nairacloud.ng", pw: "Admin1234" },
              { label: "Developer", email: "dev@nairacloud.ng", pw: "Dev12345" },
              { label: "Viewer", email: "viewer@nairacloud.ng", pw: "View1234" },
            ].map((d) => (
              <button
                key={d.email}
                type="button"
                onClick={() => { setEmail(d.email); setPassword(d.pw); }}
                className="flex w-full items-center justify-between rounded-md border border-white/[0.04] bg-white/[0.02] px-3 py-2 text-left transition-all hover:border-accent/20 hover:bg-accent/[0.04] group"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-white/60 group-hover:text-white/80">{d.label}</p>
                  <p className="font-mono text-[10px] text-white/25 group-hover:text-white/40 truncate">{d.email}</p>
                </div>
                <span className="shrink-0 rounded border border-white/[0.06] bg-white/[0.03] px-1.5 py-0.5 font-mono text-[9px] text-white/20 group-hover:border-accent/20 group-hover:text-accent/60 transition-colors">
                  Fill
                </span>
              </button>
            ))}
          </div>
        </div>
      </form>
    </AuthCard>
  );
}
