"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PriceTag, CapacityBanner } from "@nairacloud/ui";
import { toast } from "sonner";
import { Check, ArrowRight, ArrowLeft, Plus, Globe, Ghost, Drop, Database, LockKey, Key, Copy } from "@phosphor-icons/react";
import { ApiError } from "@nairacloud/api-client";
import { api } from "@/lib/api";
import { AddSshKeyDialog } from "@/components/add-ssh-key-dialog";

type Plan = { id: string; slug: string; name: string; description: string; cpu: number; ramMb: number; storageGb: number; priceNgn: number; status: string };
type SshKey = { id: string; name: string; fingerprint: string; createdAt: string };

const OSES = ["Ubuntu 22.04", "Ubuntu 24.04", "Debian 12", "AlmaLinux 9"] as const;
const OS_SLUG: Record<string, string> = {
  "Ubuntu 22.04": "ubuntu-22.04",
  "Ubuntu 24.04": "ubuntu-24.04",
  "Debian 12": "debian-12",
  "AlmaLinux 9": "almalinux-9",
};
const APPS = [
  { name: "WordPress", desc: "The world's most popular CMS on Ubuntu 22.04.", icon: Globe },
];
const APP_SLUG: Record<string, string> = {
  WordPress: "wordpress",
};
const PROVISION_STEPS = ["Payment verified", "Server assigned", "Instance booting", "Network configured", "Ready"];

function generateRootPassword(length = 20): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#$%^&*";
  const all = upper + lower + digits;
  const bytes = crypto.getRandomValues(new Uint8Array(length + 8));
  const charAt = (s: string, i: number) => s.charAt(bytes[i] as number % s.length);
  const chars: string[] = [
    charAt(upper, 0),
    charAt(lower, 1),
    charAt(digits, 2),
    charAt(symbols, 3),
  ];
  let i = 4;
  for (let n = 4; n < length; n += 1) {
    const b = bytes[i++ % bytes.length] as number;
    chars.push(n % 7 === 0 ? charAt(symbols, b) : charAt(all, b));
  }
  for (let n = chars.length - 1; n > 0; n -= 1) {
    const j = (bytes[(i++ + n) % bytes.length] as number) % (n + 1);
    const tmp = chars[n] as string;
    chars[n] = chars[j] as string;
    chars[j] = tmp;
  }
  return chars.join("");
}

type CreateNext = {
  action: "provisioning" | "fund_required" | "checkout";
  message?: string;
  instanceId?: string;
  planId?: string;
  recreate?: Record<string, unknown>;
};

export default function DeployWizard() {
  const router = useRouter();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [sshKeys, setSshKeys] = useState<SshKey[]>([]);
  const [planId, setPlanId] = useState<string | null>(null);
  const [imageType, setImageType] = useState<"os" | "app">("os");
  const [os, setOs] = useState<string | null>(null);
  const [authMethod, setAuthMethod] = useState<"ssh-key" | "password">("ssh-key");
  const [rootPassword, setRootPassword] = useState("");
  const [passwordCopied, setPasswordCopied] = useState(false);
  const [keyId, setKeyId] = useState<string | null>(null);
  const [hostname, setHostname] = useState("");
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [provisioning, setProvisioning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [payWith, setPayWith] = useState<"wallet" | "checkout">("wallet");
  const [deploying, setDeploying] = useState(false);
  const [pollInstanceId, setPollInstanceId] = useState<string | null>(null);
  const [waitlisted, setWaitlisted] = useState(false);
  const [longWait, setLongWait] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const [pl, keys] = await Promise.all([
          api().get("/v1/plans") as Promise<Plan[]>,
          api().get("/v1/ssh-keys") as Promise<SshKey[]>,
        ]);
        setPlans(pl ?? []);
        setSshKeys(keys ?? []);
      } catch (err) {
        console.error("Failed to load plans/keys", err);
      }
    };
    void load();
  }, []);

  const planById = (id: string) => plans.find((p) => p.id === id);

  const taken = false;
  const hostnameInvalid = !/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(hostname.trim()) || hostname.trim().length < 3 || hostname.trim().length > 24 || taken;
  const plan = planById(planId ?? "");

  const canDeploy = planId !== null && plan?.status === "ACTIVE" && os !== null && (authMethod === "password" ? rootPassword.length >= 16 : keyId !== null) && !hostnameInvalid;

  const missingStep = (): string | null => {
    if (planId === null || !plan || plan.status !== "ACTIVE") return "Select an available plan to continue.";
    if (os === null) return "Choose an operating system to continue.";
    if (authMethod === "ssh-key" && keyId === null) return "Add or select an SSH key to continue.";
    if (authMethod === "password" && rootPassword.length < 16) return "Generate your root password to continue.";
    if (hostnameInvalid) return "Enter a valid hostname (3-24 lowercase letters, numbers, or hyphens).";
    return null;
  };

  const imageSlug = () => {
    if (!os) return null;
    if (imageType === "os") return OS_SLUG[os] ?? null;
    return APP_SLUG[os] ?? null;
  };

  useEffect(() => {
    if (!provisioning || !pollInstanceId) return;
    if (progress < PROVISION_STEPS.length - 1) {
      const t = setTimeout(() => setProgress((p) => p + 1), 800);
      return () => clearTimeout(t);
    }
    let cancelled = false;
    let polls = 0;
    const tick = async () => {
      try {
        polls += 1;
        if (polls === 10) setLongWait(true);
        const inst = (await api().get(`/v1/instances/${pollInstanceId}`)) as { status: string };
        if (cancelled) return;
        const s = (inst.status ?? "").toUpperCase();
        if (s === "RUNNING" || s === "BOOTING" || s === "STOPPED") {
          setProgress(PROVISION_STEPS.length);
          toast.success(`${hostname.trim()}.nairacloud.app is provisioning`);
          router.push(`/dashboard/instances/${pollInstanceId}`);
          return;
        }
        if (s === "ERROR") {
          toast.error("Provisioning failed");
          setProvisioning(false);
          return;
        }
        if (s === "WAITLISTED") {
          setWaitlisted(true);
          setProvisioning(false);
          return;
        }
        setTimeout(() => void tick(), 2500);
      } catch {
        toast.error("Could not refresh instance status");
      }
    };
    void tick();
    return () => {
      cancelled = true;
    };
  }, [provisioning, pollInstanceId, progress, hostname, router]);

  const deploy = async () => {
    if (!canDeploy || !plan || !os || deploying) return;
    const image = imageSlug();
    if (!image) {
      toast.error(imageType === "app" ? "That marketplace image is not available yet" : "Invalid OS image");
      return;
    }
    setDeploying(true);
    try {
      const res = (await api().post("/v1/instances", {
        planId: plan.id,
        hostname: hostname.trim(),
        image,
        imageType,
        authMethod,
        sshKeyId: authMethod === "ssh-key" ? keyId : undefined,
        rootPassword: authMethod === "password" ? rootPassword : undefined,
        payWith: plan.priceNgn === 0 ? undefined : payWith,
      })) as { instance?: { id: string } | null; next?: CreateNext };

      const next = res.next;
      if (!next) {
        toast.error("Unexpected deploy response");
        return;
      }

      if (next.action === "fund_required") {
        sessionStorage.setItem(
          "nc_redeploy",
          JSON.stringify({
            planId: plan.id,
            hostname: hostname.trim(),
            image,
            imageType,
            authMethod,
            sshKeyId: authMethod === "ssh-key" ? keyId : undefined,
            rootPassword: authMethod === "password" ? rootPassword : undefined,
            payWith: "wallet",
          }),
        );
        toast.message("Insufficient wallet balance — fund your wallet, then retry deploy");
        router.push("/dashboard/billing/wallet");
        return;
      }

      if (next.action === "checkout") {
        const instanceId = next.instanceId ?? res.instance?.id;
        if (!instanceId) {
          toast.error("Checkout instance missing");
          return;
        }
        sessionStorage.setItem("nc_checkout_instance", instanceId);
        const checkout = (await api().post("/v1/billing/checkout", { instanceId })) as {
          authorization_url?: string;
        };
        if (!checkout.authorization_url) {
          toast.error("Could not start Paystack checkout");
          return;
        }
        window.location.href = checkout.authorization_url;
        return;
      }

      // provisioning
      const instanceId = res.instance?.id;
      if (!instanceId) {
        toast.error("Instance id missing after deploy");
        return;
      }
      setPollInstanceId(instanceId);
      setProgress(0);
      setProvisioning(true);
    } catch (err) {
      const detail = err instanceof ApiError ? `${err.message}${err.code ? ` (${err.code})` : ""}` : "Unexpected error";
      toast.error(`Deployment failed: ${detail}`);
    } finally {
      setDeploying(false);
    }
  };

  const addDeployedKey = async (name: string, publicKey: string) => {
    try {
      const key = await api().post("/v1/ssh-keys", { name, publicKey }) as SshKey;
      setSshKeys((k) => [key, ...k]);
      setKeyId(key.id);
      toast.success("SSH key saved");
    } catch (err) {
      toast.error("Key save failed");
    }
  };

  if (waitlisted) {
    return (
      <section className="mx-auto max-w-xl pt-12">
        <div className="rounded-md border border-border bg-surface/30 p-8">
          <h2 className="text-xl font-medium tracking-tight text-text">Instance waitlisted</h2>
          <p className="mt-3 text-sm leading-relaxed text-text-muted">
            Every server is at capacity right now, so <span className="font-mono text-accent">{hostname.trim()}</span> was added to the
            waitlist. It will be provisioned automatically the moment a server frees up — you&apos;ll get an email when it boots.
          </p>
          <a href="/dashboard/instances" className="press mt-6 inline-flex items-center gap-2 rounded-md border border-border px-4 py-2 text-sm font-medium hover:border-border-hover transition-colors">
            Back to instances
          </a>
        </div>
      </section>
    );
  }

  if (provisioning) {
    return (
      <section className="mx-auto max-w-xl pt-12">
        <Provisioning progress={progress} hostname={hostname.trim()} />
        {longWait && (
          <p className="mt-4 text-center text-sm text-text-muted">
            This is taking a little longer than usual — your instance is still being created.
          </p>
        )}
      </section>
    );
  }

  return (
    <div className="max-w-6xl">
      <div className="mb-8">
        <button onClick={() => router.push("/dashboard/instances")} className="mb-4 inline-flex items-center gap-2 text-sm text-text-muted hover:text-text transition-colors">
          <ArrowLeft size={14} /> Back to Instances
        </button>
        <h1 className="text-2xl font-semibold tracking-tight text-text">Deploy instance</h1>
      </div>

      <div className="flex flex-col lg:flex-row gap-12">
        
        {/* Left Column: Configuration Steps */}
        <div className="flex-1 space-y-12">
          
          <StepSection title="1. Choose plan">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {plans.map((p: Plan) => {
                const disabled = p.status !== "ACTIVE";
                const selected = planId === p.id;
                const limited = p.status === "LIMITED";
                return (
                  <div key={p.id} className="relative">
                    <button type="button" role="radio" aria-checked={selected} disabled={disabled} onClick={() => setPlanId(p.id)} className={`w-full rounded-md border bg-surface/30 p-5 text-left transition-colors disabled:cursor-not-allowed group ${selected ? "border-accent bg-accent/5 ring-1 ring-accent/30" : "border-border hover:border-border-hover"} ${disabled ? "opacity-50" : ""}`}>
                      <div className="flex items-center justify-between mb-3">
                        <h3 className="font-semibold text-text group-hover:text-accent transition-colors">{p.name}</h3>
                        {p.name === "STARTER" && <span className="rounded-[4px] bg-accent/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-accent">Popular</span>}
                      </div>
                      <p className="mb-3 font-mono text-xs text-text-muted/80">{p.cpu} vCPU &middot; {p.ramMb / 1024}GB RAM &middot; {p.storageGb}GB NVMe</p>
                      <p><PriceTag amount={p.priceNgn} className="text-xl font-bold text-text" /><span className="text-xs text-text-muted"> / mo</span></p>
                    </button>
                    {limited && <div className="mt-2"><CapacityBanner plan={p.name} /></div>}
                  </div>
                );
              })}
            </div>
          </StepSection>

          <StepSection title="2. Choose image">
            <div className="mb-4 flex border-b border-border/60">
              <button type="button" onClick={() => setImageType("os")} className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${imageType === "os" ? "border-accent text-accent" : "border-transparent text-text-muted hover:text-text"}`}>Operating System</button>
              <button type="button" onClick={() => setImageType("app")} className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${imageType === "app" ? "border-accent text-accent" : "border-transparent text-text-muted hover:text-text"}`}>Marketplace <span className="rounded bg-accent/20 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-accent font-bold">1-Click</span></button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {imageType === "os" ? OSES.map((o) => (
                <button key={o} type="button" role="radio" aria-checked={os === o} onClick={() => setOs(o)} className={`rounded-md border bg-surface/30 px-5 py-4 text-left transition-colors group ${os === o ? "border-accent bg-accent/5 ring-1 ring-accent/30" : "border-border hover:border-border-hover"}`}>
                  <span className={`font-mono text-sm font-semibold transition-colors ${os === o ? "text-accent" : "text-text group-hover:text-accent"}`}>{o}</span>
                </button>
              )) : APPS.map((a) => (
                <button key={a.name} type="button" role="radio" aria-checked={os === a.name} onClick={() => setOs(a.name)} className={`rounded-md border bg-surface/30 p-4 text-left transition-colors group flex items-start gap-3 ${os === a.name ? "border-accent bg-accent/5 ring-1 ring-accent/30" : "border-border hover:border-border-hover"}`}>
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-surface-hover text-text-muted">
                    <a.icon size={18} />
                  </div>
                  <div>
                    <span className={`block font-semibold transition-colors ${os === a.name ? "text-accent" : "text-text group-hover:text-accent"}`}>{a.name}</span>
                    <span className="block text-[11px] text-text-muted mt-0.5">{a.desc}</span>
                  </div>
                </button>
              ))}
            </div>
          </StepSection>

          <StepSection title="3. Configure access">
            <div className="mb-5 flex rounded-md border border-border bg-surface/30 p-1">
              <button
                type="button"
                onClick={() => setAuthMethod("password")}
                className={`flex flex-1 items-center justify-center gap-2 rounded-sm px-3 py-2.5 text-sm font-medium transition-colors ${authMethod === "password" ? "bg-accent text-accent-fg" : "text-text-muted hover:text-text"}`}
              >
                <LockKey size={15} weight="bold" /> Root password
              </button>
              <button
                type="button"
                onClick={() => setAuthMethod("ssh-key")}
                className={`flex flex-1 items-center justify-center gap-2 rounded-sm px-3 py-2.5 text-sm font-medium transition-colors ${authMethod === "ssh-key" ? "bg-accent text-accent-fg" : "text-text-muted hover:text-text"}`}
              >
                <Key size={15} weight="bold" /> SSH key
              </button>
            </div>

            {authMethod === "password" ? (
              <div className="space-y-3">
                <div className="rounded-md border border-border bg-surface/30 p-4">
                  <p className="mb-1 text-xs text-text-muted">Your root password</p>
                  <div className="flex items-center gap-2">
                    <code className="min-w-0 flex-1 truncate rounded-sm border border-border bg-bg px-3 py-2 font-mono text-sm text-accent">{rootPassword || "…"}</code>
                    <button
                      type="button"
                      onClick={() => {
                        if (!rootPassword) return;
                        void navigator.clipboard.writeText(rootPassword).then(() => {
                          setPasswordCopied(true);
                          setTimeout(() => setPasswordCopied(false), 1500);
                        });
                      }}
                      className="press inline-flex items-center gap-1.5 rounded-sm border border-border px-3 py-2 text-xs font-semibold hover:border-border-hover"
                    >
                      <Copy size={13} /> {passwordCopied ? "Copied" : "Copy"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRootPassword(generateRootPassword());
                        setPasswordCopied(false);
                      }}
                      className="press inline-flex items-center gap-1.5 rounded-sm border border-border px-3 py-2 text-xs font-semibold hover:border-border-hover"
                    >
                      Regenerate
                    </button>
                  </div>
                  <p className="mt-3 text-text-muted text-xs leading-relaxed">
                    Save this password somewhere safe — it will be shown on the instance page after boot so you can copy it again. You&apos;ll connect with{" "}
                    <code className="font-mono text-text">ssh root@&lt;public-ip&gt; -p &lt;port&gt;</code>.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-text-muted">
                  Add a public key and we never store the private half, or switch to a root password above.
                </p>

                {sshKeys.map((k) => (
                  <label key={k.id} className={`flex cursor-pointer items-center gap-3 rounded-md border bg-surface/30 px-5 py-4 transition-colors ${keyId === k.id ? "border-accent bg-accent/5 ring-1 ring-accent/30" : "border-border hover:border-border-hover"}`}>
                    <input type="radio" name="sshkey" checked={keyId === k.id} onChange={() => setKeyId(k.id)} className="h-4 w-4 accent-accent cursor-pointer" />
                    <span className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center sm:justify-between">
                      <span className="block text-sm font-medium">{k.name}</span>
                      <span className="block truncate font-mono text-xs text-text-muted mt-1 sm:mt-0">{k.fingerprint}</span>
                    </span>
                  </label>
                ))}

                <button type="button" onClick={() => setShowKeyModal(true)} className="press inline-flex items-center gap-2 rounded-md border border-dashed border-border/70 bg-surface/10 px-5 py-3 text-sm font-medium hover:border-accent hover:text-accent transition-colors w-full sm:w-auto">
                  <Plus size={16} /> Generate or add SSH key
                </button>
              </div>
            )}
          </StepSection>

          <StepSection title="4. Configure hostname">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex items-center rounded-md border border-border bg-surface/30 px-3 focus-within:border-accent focus-within:ring-1 focus-within:ring-accent/30 transition-all">
                <input 
                  id="hostname" 
                  value={hostname} 
                  onChange={(e) => setHostname(e.target.value.toLowerCase())} 
                  spellCheck={false} 
                  autoComplete="off" 
                  placeholder="production-api"
                  className="w-full sm:w-64 bg-transparent py-3 font-mono text-sm focus:outline-none text-text" 
                />
              </div>
              <span className="font-mono text-sm text-text-muted/60 bg-surface px-3 py-3 rounded-md border border-border/50">.nairacloud.app</span>
            </div>
            {hostname && hostnameInvalid && (
              <p role="alert" className="mt-2 text-[13px] text-danger font-medium flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-danger"></span>
                Must be 3-24 lowercase letters, numbers, or hyphens. No spaces.
              </p>
            )}
          </StepSection>

        </div>

        {/* Right Column: Sticky Summary */}
        <div className="lg:w-80 shrink-0">
          <div className="sticky top-24 rounded-md border border-border bg-surface/30 p-6 shadow-sm">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-text-muted mb-6">Configuration summary</h2>
            
            <dl className="space-y-4 text-sm divide-y divide-border/40">
              <SummaryRow label="Plan" value={plan ? plan.name : "Not selected"} />
              <SummaryRow label="OS" value={os ?? "Not selected"} />
              <SummaryRow label="Hostname" value={hostname && !hostnameInvalid ? hostname : "Pending"} />
              <SummaryRow label="SSH Key" value={sshKeys.find((k) => k.id === keyId)?.name ?? "Not selected"} />
            </dl>

            <div className="mt-8 pt-4 border-t border-border/60">
              <div className="flex items-end justify-between mb-4">
                <span className="text-sm font-medium text-text-muted">Total Price</span>
                <span className="font-mono text-2xl font-bold text-text">{plan ? <PriceTag amount={plan.priceNgn} /> : "₦0"}</span>
              </div>

              {plan && plan.priceNgn > 0 && (
                <div className="mb-4 space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">Pay with</p>
                  <label className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm ${payWith === "wallet" ? "border-accent bg-accent/5" : "border-border"}`}>
                    <input type="radio" name="payWith" checked={payWith === "wallet"} onChange={() => setPayWith("wallet")} className="accent-accent" />
                    Wallet balance
                  </label>
                  <label className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm ${payWith === "checkout" ? "border-accent bg-accent/5" : "border-border"}`}>
                    <input type="radio" name="payWith" checked={payWith === "checkout"} onChange={() => setPayWith("checkout")} className="accent-accent" />
                    Paystack (card / transfer / USSD)
                  </label>
                </div>
              )}
              
              <button 
                type="button" 
                onClick={() => { const missing = missingStep(); if (missing) { toast.error(missing); return; } void deploy(); }} 
                disabled={deploying || provisioning} 
                className="press flex w-full items-center justify-center gap-2 rounded-md bg-accent px-4 py-3 text-sm font-bold text-accent-fg hover:bg-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {deploying ? "Starting…" : "Pay & Deploy"} <ArrowRight size={16} weight="bold" />
              </button>
              <p className="mt-3 text-center text-[10px] text-text-muted">
                {plan && plan.priceNgn === 0
                  ? "Free plan — no payment required."
                  : payWith === "wallet"
                    ? "Balance is debited only after the API confirms funds."
                    : "You will complete Paystack checkout; redirect is not success."}
              </p>
            </div>
          </div>
        </div>

      </div>

      <AddSshKeyDialog open={showKeyModal} onSave={addDeployedKey} onClose={() => setShowKeyModal(false)} />
    </div>
  );
}

function StepSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-5 text-lg font-semibold text-text">{title}</h2>
      {children}
    </section>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between py-2 gap-4">
      <dt className="text-text-muted shrink-0">{label}</dt>
      <dd className="font-mono text-right text-text">{value}</dd>
    </div>
  );
}

function Provisioning({ progress, hostname }: { progress: number; hostname: string }) {
  return (
    <div className="rounded-md border border-border bg-surface/30 p-8">
      <h2 className="text-xl font-medium tracking-tight mb-8">Provisioning <span className="font-mono text-accent">{hostname}</span>...</h2>
      <ul className="space-y-6">
        {PROVISION_STEPS.map((label, i) => {
          const done = i < progress;
          const active = i === progress;
          return (
            <li key={label} className={`flex items-center gap-4 text-sm transition-opacity ${done || active ? "opacity-100" : "opacity-40"}`}>
              <span aria-hidden className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors ${done ? "bg-accent text-accent-fg" : active ? "dot-live border border-accent bg-accent/20 text-accent" : "border border-border bg-surface"}`}>
                {done ? <Check size={12} weight="bold" /> : active ? <span className="h-1.5 w-1.5 rounded-full bg-accent" /> : ""}
              </span>
              <span className={`font-mono ${done || active ? "text-text" : "text-text-muted"}`}>{label}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

