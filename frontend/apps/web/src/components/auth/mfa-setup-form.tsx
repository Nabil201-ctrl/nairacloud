"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field, SubmitButton } from "./field";
import { useMfaSetup, useMfaVerifyCode } from "@/features/auth/session";
import { errorMessage } from "@/lib/errors";

export function MfaSetupForm() {
  const router = useRouter();
  const [secret, setSecret] = useState("");
  const [otpauthUrl, setOtpauthUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [stage, setStage] = useState<"setup" | "verify">("setup");
  const [otp, setOtp] = useState("");
  const mfaSetup = useMfaSetup();
  const mfaVerifyCode = useMfaVerifyCode();

  async function handleSetup() {
    setError("");
    setLoading(true);
    try {
      const result = await mfaSetup.mutateAsync();
      setSecret(result.secret);
      setOtpauthUrl(result.otpauthUrl);
      setStage("verify");
    } catch (err) {
      setError(errorMessage(err, "Failed to set up MFA. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await mfaVerifyCode.mutateAsync({ token: otp });
      router.push("/dashboard");
    } catch {
      setError("Invalid code. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form noValidate className="space-y-4">
      {stage === "setup" ? (
        <>
          <button type="button" onClick={handleSetup} disabled={mfaSetup.isPending} className="w-full py-3 rounded-full bg-white text-[15px] font-semibold text-black shadow-[0_1px_0_rgba(255,255,255,0.6)_inset,0_8px_24px_-8px_rgba(134,239,172,0.45)] transition hover:bg-white/90 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#86efac]/30">
            {mfaSetup.isPending ? "Setting up…" : "Set up MFA"}
          </button>
          {secret && (
            <div className="bg-white/[0.03] rounded-xl border border-white/10 p-4 space-y-3">
              <p className="text-xs font-medium text-white/60">Secret key</p>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-white break-all">{secret}</span>
                <button
                  type="button"
                  className="text-xs text-white/50 hover:text-white"
                  onClick={() => {
                    navigator.clipboard.writeText(secret);
                  }}
                >
                  Copy
                </button>
              </div>
              <p className="text-xs font-medium text-white/60">Scan this URL with your authenticator app</p>
              <span className="text-xs text-white/50 break-all">{otpauthUrl}</span>
            </div>
          )}
        </>
      ) : (
        <>
          <Field
            label="Verification code"
            name="otp"
            placeholder="123456"
            maxLength={6}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
            required
          />
          {error && (
            <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
              {error}
            </p>
          )}
          <div className="pt-2">
            <SubmitButton loading={loading || mfaVerifyCode.isPending}>Enable MFA</SubmitButton>
          </div>
        </>
      )}
      <p className="text-center text-xs leading-relaxed text-white/40">
        Skip MFA?{" "}
        <Link href="/dashboard" className="text-white/70 underline-offset-2 hover:underline">
          Go to dashboard
        </Link>
      </p>
    </form>
  );
}
