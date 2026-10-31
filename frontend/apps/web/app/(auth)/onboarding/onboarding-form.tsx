"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ApiError } from "@nairacloud/api-client";
import { api } from "@/lib/api";
import { sshKeySchema, email as emailSchema } from "@/lib/validation";
import { downloadTextFile, generateEd25519SshKey } from "@/lib/ssh-keygen";
import { AuthCard } from "@/components/auth-card";
import { Field, Submit, inputClass } from "@/components/field";
import { SecondaryButton } from "@/components/dashboard";
import { OtpInput } from "@/components/otp-input";
import { EnvelopeSimple } from "@phosphor-icons/react";
import { cn } from "@nairacloud/ui";
import {
  Globe,
  Code,
  Robot,
  GraduationCap,
  TerminalWindow,
  Key,
  ArrowRight,
  WarningCircle,
  Check,
  Sparkle,
  DownloadSimple,
} from "@phosphor-icons/react";

const USE_CASES = [
  { id: "Website", label: "Web App", desc: "Next.js, Laravel, WordPress", icon: Globe },
  { id: "API", label: "Backend API", desc: "Node.js, Go, Python", icon: Code },
  { id: "Bot", label: "Worker / Bot", desc: "Cron jobs, scrapers, queues", icon: Robot },
  { id: "Learning", label: "Experiments", desc: "Prototyping, staging", icon: GraduationCap },
  { id: "Other", label: "Custom", desc: "Databases, VPNs, more", icon: TerminalWindow },
] as const;

export function OnboardingForm() {
  const params = useSearchParams();
  // Page gate only allows ACTIVE sessions here — email OTP already happened on
  // /verify-email. Start at use-case selection (legacy step 1 OTP kept for
  // ?email= deep links that still need verification).
  const [step, setStep] = useState(params.get("email") ? 1 : 2);
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [otp, setOtp] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [useCase, setUseCase] = useState<string>("Website");
  const [keyName, setKeyName] = useState("");
  const [publicKey, setPublicKey] = useState("");
  const [privateKey, setPrivateKey] = useState("");
  const [privateFilename, setPrivateFilename] = useState("");
  const [savedPrivate, setSavedPrivate] = useState(false);
  const [mode, setMode] = useState<"generate" | "paste">("generate");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  function finish(redirect: string): void {
    const secure = typeof window !== "undefined" && window.location.protocol === "https:" ? "; secure" : "";
    document.cookie = `nc_onboarded=1; path=/; max-age=31536000; samesite=lax${secure}`;
    // Full navigation so dashboard layout sees nc_onboarded on the first request.
    window.location.assign(redirect);
  }

  async function finishAndRoute(): Promise<void> {
    setPending(true);
    // Mark onboarded first, then navigate — don't block redirect on instances fetch.
    const secure = typeof window !== "undefined" && window.location.protocol === "https:" ? "; secure" : "";
    document.cookie = `nc_onboarded=1; path=/; max-age=31536000; samesite=lax${secure}`;
    try {
      const data = await api().get<unknown>("/v1/instances?page=1&limit=1");
      const items = Array.isArray(data)
        ? data
        : data && typeof data === "object" && Array.isArray((data as { items?: unknown[] }).items)
          ? (data as { items: unknown[] }).items
          : [];
      window.location.assign(items.length === 0 ? "/dashboard/instances/new" : "/dashboard");
    } catch {
      window.location.assign("/dashboard");
    }
  }

  async function onVerifyEmail(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!emailSchema.safeParse(email).success || otp.length !== 6) {
      setError("Enter your email and the 6-digit code");
      return;
    }
    setPending(true);
    setError("");
    try {
      await api().post("/v1/auth/verify-email", { email, otp });
      toast.success("Email verified — welcome!");
      setStep(2);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Invalid or expired code. Try again.",
      );
    } finally {
      setPending(false);
    }
  }

  async function onResend(): Promise<void> {
    if (cooldown > 0 || !emailSchema.safeParse(email).success) return;
    try {
      await api().post("/v1/auth/resend-verification", { email });
      setCooldown(45);
      toast.success("New code sent to your inbox");
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Could not resend. Wait a moment.",
      );
    }
  }

  async function onGenerateKey(): Promise<void> {
    setPending(true);
    setError("");
    try {
      const key = await generateEd25519SshKey(keyName || "nairacloud");
      setKeyName(key.name);
      setPublicKey(key.publicKey);
      setPrivateKey(key.privateKey);
      setPrivateFilename(key.filename);
      downloadTextFile(key.filename, key.privateKey);
      setSavedPrivate(true);
      toast.success("Private key downloaded — keep it safe");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate key");
    } finally {
      setPending(false);
    }
  }

  async function onAddKey(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (mode === "generate" && !savedPrivate) {
      setError("Download and confirm you saved the private key first");
      return;
    }
    const parsed = sshKeySchema.safeParse({
      name: keyName || "primary-key",
      publicKey: publicKey.trim(),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please provide a valid key");
      return;
    }
    setPending(true);
    setError("");
    try {
      await api().post("/v1/ssh-keys", parsed.data);
      toast.success("SSH key configured");
      await finishAndRoute();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not save the SSH key",
      );
      setPending(false);
    }
  }

  return (
    <AuthCard
      title={
        step === 1
          ? "Verify your email"
          : step === 2
            ? "What are you building?"
            : "Add your SSH key"
      }
      sub={
        step === 1
          ? "Enter the 6-digit code we sent to your inbox."
          : step === 2
            ? "Helps us optimize your dashboard experience."
            : "Authorize your machine for instant root access."
      }
      badge={
        step === 1 ? "STEP 1 OF 3" : step === 2 ? "STEP 2 OF 3" : "STEP 3 OF 3"
      }
    >
      <div className="mb-5 flex gap-1.5" aria-hidden>
        <div className="h-[3px] flex-1 rounded-sm bg-primary" />
        <div
          className={`h-[3px] flex-1 rounded-sm transition-colors duration-300 ${
            step >= 2 ? "bg-primary" : "bg-border-subtle"
          }`}
        />
        <div
          className={`h-[3px] flex-1 rounded-sm transition-colors duration-300 ${
            step >= 3 ? "bg-primary" : "bg-border-subtle"
          }`}
        />
      </div>

      {step === 1 ? (
        <form
          onSubmit={(e) => void onVerifyEmail(e)}
          className="space-y-4"
          noValidate
        >
          <Field label="Email">
            <input
              type="email"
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
                Verification code
              </label>
              <span className="font-mono text-[11px] text-text-muted">6 digits</span>
            </div>
            <OtpInput value={otp} onChange={setOtp} />
          </div>

          {error && (
            <div className="flex items-start gap-2.5 rounded-sm border border-danger/25 bg-danger/5 px-3.5 py-2.5 text-[12px] leading-relaxed text-danger">
              <WarningCircle size={15} weight="fill" className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="pt-1">
            <Submit pending={pending}>
              <span>Verify & continue</span>
              <ArrowRight size={15} weight="bold" />
            </Submit>
          </div>

          <div className="flex items-center justify-between border-t border-border-subtle pt-4">
            <span className="text-[12px] text-text-muted">No code received?</span>
            <button
              type="button"
              onClick={() => void onResend()}
              disabled={cooldown > 0}
              className="inline-flex items-center gap-1 text-[12px] font-medium text-accent transition-colors hover:text-accent-hover disabled:text-text-disabled"
            >
              <EnvelopeSimple size={13} />
              <span>{cooldown > 0 ? `${cooldown}s` : "Resend"}</span>
            </button>
          </div>
        </form>
      ) : step === 2 ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setStep(3);
          }}
          className="space-y-4"
        >
          <div className="grid gap-2">
            {USE_CASES.map((u) => {
              const Icon = u.icon;
              const sel = useCase === u.id;
              return (
                <button
                  type="button"
                  key={u.id}
                  onClick={() => setUseCase(u.id)}
                  className={`flex items-center gap-3 rounded-sm border p-3 text-left transition-colors duration-150 ${
                    sel
                      ? "border-border-hover bg-surface-hover"
                      : "border-border bg-surface hover:border-border-hover hover:bg-surface-hover/60"
                  }`}
                >
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border transition-colors ${
                      sel
                        ? "border-border-hover bg-control text-text"
                        : "border-border bg-card text-text-muted"
                    }`}
                  >
                    <Icon size={16} weight={sel ? "bold" : "regular"} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[13px] font-medium text-text">
                        {u.label}
                      </span>
                      {sel && (
                        <Check
                          size={13}
                          weight="bold"
                          className="text-accent"
                        />
                      )}
                    </div>
                    <p className="text-[12px] text-text-muted">{u.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="pt-1">
            <Submit pending={false}>
              <span>Continue</span>
              <ArrowRight size={15} weight="bold" />
            </Submit>
          </div>
        </form>
      ) : (
        <form
          onSubmit={(e) => void onAddKey(e)}
          className="space-y-4"
          noValidate
        >
          <div
            className="flex rounded-sm border border-border bg-surface p-0.5"
            role="tablist"
            aria-label="SSH key source"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "generate"}
              onClick={() => {
                setMode("generate");
                setError("");
              }}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-sm px-3 py-2 text-[12px] font-medium transition-colors ${
                mode === "generate"
                  ? "bg-primary text-primary-foreground"
                  : "text-text-muted hover:text-text"
              }`}
            >
              <Sparkle size={13} weight="bold" /> Auto-generate
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "paste"}
              onClick={() => {
                setMode("paste");
                setPrivateKey("");
                setSavedPrivate(false);
                setError("");
              }}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-sm px-3 py-2 text-[12px] font-medium transition-colors ${
                mode === "paste"
                  ? "bg-primary text-primary-foreground"
                  : "text-text-muted hover:text-text"
              }`}
            >
              Paste existing
            </button>
          </div>

          <Field label="Key name">
            <input
              className={inputClass}
              value={keyName}
              onChange={(e) => {
                setKeyName(e.target.value);
                if (mode === "generate" && privateKey) {
                  setPrivateKey("");
                  setPublicKey("");
                  setSavedPrivate(false);
                }
              }}
              placeholder="e.g. macbook-pro"
            />
          </Field>

          {mode === "paste" ? (
            <Field label="Public key">
              <textarea
                className={cn(
                  inputClass,
                  "h-auto min-h-[72px] py-2.5 font-mono text-[11px] leading-relaxed",
                )}
                rows={3}
                value={publicKey}
                onChange={(e) => setPublicKey(e.target.value)}
                placeholder="ssh-ed25519 AAAAC3Nz... you@laptop"
              />
            </Field>
          ) : (
            <div className="space-y-3">
              {!privateKey ? (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => void onGenerateKey()}
                  className="press flex h-9 w-full items-center justify-center gap-2 rounded-sm border border-dashed border-border bg-surface px-4 text-[13px] font-medium text-text-secondary transition-colors hover:border-border-hover hover:text-text disabled:opacity-50"
                >
                  <Sparkle size={15} weight="bold" />
                  {pending ? "Generating…" : "Generate ed25519 keypair"}
                </button>
              ) : (
                <>
                  <div className="rounded-sm border border-warning/30 bg-warning/10 px-3.5 py-3 text-[12px] text-text-secondary">
                    <p className="font-medium text-warning">Private key downloaded</p>
                    <p className="mt-1 text-text-muted">
                      We never store it. Keep `{privateFilename}` safe.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        downloadTextFile(privateFilename, privateKey);
                        setSavedPrivate(true);
                      }}
                      className="press mt-2 inline-flex h-8 items-center gap-1.5 rounded-sm border border-border px-2.5 text-[11px] font-medium text-text-secondary hover:border-border-hover hover:text-text"
                    >
                      <DownloadSimple size={13} /> Download again
                    </button>
                  </div>
                  <label className="flex cursor-pointer items-start gap-2 text-[12px] text-text-muted">
                    <input
                      type="checkbox"
                      checked={savedPrivate}
                      onChange={(e) => setSavedPrivate(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-accent"
                    />
                    <span>
                      I saved the private key and understand only the public key
                      is stored.
                    </span>
                  </label>
                </>
              )}
            </div>
          )}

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
            <Submit
              pending={pending}
              disabled={mode === "generate" && (!publicKey || !savedPrivate)}
            >
              <Key size={15} weight="bold" />
              <span>Save key & enter dashboard</span>
            </Submit>
            <SecondaryButton
              type="button"
              onClick={() => void finishAndRoute()}
              className="w-full"
            >
              Skip for now
            </SecondaryButton>
          </div>
        </form>
      )}
    </AuthCard>
  );
}
