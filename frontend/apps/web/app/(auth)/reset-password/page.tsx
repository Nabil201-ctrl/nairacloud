"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ApiError } from "@nairacloud/api-client";
import { api } from "@/lib/api";
import { password as passwordSchema } from "@/lib/validation";
import { AuthCard } from "@/components/auth-card";
import { PasswordInput, Submit } from "@/components/field";
import { PasswordStrength } from "@/components/password-strength";
import {
  WarningCircle,
  Key,
  ArrowRight,
  ArrowLeft,
} from "@phosphor-icons/react";

function ResetForm({ token }: { token: string | null }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!token) {
      setError("This reset link is invalid or expired.");
      return;
    }
    if (!passwordSchema.safeParse(password).success) {
      setError("Password must be 8+ characters with a letter and a number");
      return;
    }
    setPending(true);
    setError("");
    try {
      await api().post("/v1/auth/reset-password", { token, password });
      toast.success("Password updated \u2014 please sign in");
      router.push("/login");
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Reset failed. Request a new link.",
      );
    } finally {
      setPending(false);
    }
  }

  if (!token) {
    return (
      <div className="space-y-6 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-red-500/20 bg-red-500/[0.07]">
          <WarningCircle size={28} weight="fill" className="text-red-400" />
        </div>
        <div>
          <h3 className="font-semibold text-white">Invalid recovery link</h3>
          <p className="mt-1.5 text-[12px] text-white/40">
            This token has expired or is malformed.
          </p>
        </div>
        <a
          href="/forgot-password"
          className="press inline-flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-3 text-[13px] font-semibold text-[#050a09] transition-all hover:bg-[#00c896]"
        >
          <span>Request new link</span>
          <ArrowRight size={15} />
        </a>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => void onSubmit(e)} className="space-y-5" noValidate>
      <div className="space-y-2">
        <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-white/40">
          New password
        </label>
        <PasswordInput
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
          placeholder="Min 8 characters"
        />
        <PasswordStrength value={password} />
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
          <Key size={15} weight="bold" />
          <span>Update password</span>
        </Submit>
      </div>

      <div className="text-center">
        <a
          href="/login"
          className="inline-flex items-center gap-1.5 text-[12px] text-white/30 transition-colors hover:text-white/60"
        >
          <ArrowLeft size={13} />
          <span>Back to sign in</span>
        </a>
      </div>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetInner />
    </Suspense>
  );
}

function ResetInner() {
  const params = useSearchParams();
  return (
    <AuthCard
      title="Create new password"
      sub="Choose a strong password to secure your instances."
    >
      <ResetForm token={params.get("token")} />
    </AuthCard>
  );
}
