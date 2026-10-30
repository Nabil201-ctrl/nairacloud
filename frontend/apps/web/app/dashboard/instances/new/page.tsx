"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PriceTag, CapacityBanner, Skeleton, CardSkeleton, formatUsd } from "@nairacloud/ui";
import { toast } from "sonner";
import { Check, ArrowRight, ArrowLeft, Plus, Globe, Copy, CircleNotch, CaretRight, Trash, Info, X } from "@phosphor-icons/react";
import { ApiError } from "@nairacloud/api-client";
import { api } from "@/lib/api";
import { AddSshKeyDialog } from "@/components/add-ssh-key-dialog";
import {
  PageHeader,
  DashCard,
  PrimaryButton,
  SecondaryButton,
  LinkButton,
  SegmentedControl,
} from "@/components/dashboard";
import {
  DISTROS,
  PLATFORMS,
  managedDependencyCostUsd,
  planFit,
  platformBySlug,
  ramLabel,
} from "@/lib/catalog";

type Plan = { id: string; slug: string; name: string; description: string; cpu: number; ramMb: number; storageGb: number; priceNgn: number; status: string };
type SshKey = { id: string; name: string; fingerprint: string; createdAt: string };

const OSES = DISTROS.map((d) => d.name);
const OS_SLUG: Record<string, string> = Object.fromEntries(DISTROS.map((d) => [d.name, d.slug]));
type ProvisionStep = {
  id: string;
  title: string;
  description: string;
  detail?: string;
  showActions?: boolean;
};

const PROVISION_STEPS: ProvisionStep[] = [
  {
    id: "payment",
    title: "Payment verified",
    description: "Transaction confirmed and wallet balance debited for monthly compute resources.",
    detail: "tx_auto_confirmed · Wallet payment ok",
  },
  {
    id: "boot",
    title: "Instance booting",
    description: "Writing OS disk image to NVMe array and initializing kernel boot sequence.",
    detail: "OS Kernel: Linux 6.x · NVMe SSD",
  },
  {
    id: "network",
    title: "Network & Security",
    description: "Allocating a public HTTPS hostname, a unique SSH port, and host firewall rules.",
    showActions: true,
  },
  {
    id: "ready",
    title: "Server ready",
    description: "Your cloud instance is live and ready for secure SSH connections.",
    detail: "Status: RUNNING · 100% Provisioned",
  },
];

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

function generateSecret(length = 32): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  let result = "";
  for (let i = 0; i < length; i += 1) {
    result += chars[bytes[i] as number % chars.length];
  }
  return result;
}

type CreateNext = {
  action: "provisioning" | "fund_required" | "checkout";
  message?: string;
  instanceId?: string;
  planId?: string;
  recreate?: Record<string, unknown>;
};

const selectClass = (selected: boolean, disabled?: boolean) =>
  `w-full rounded-md border bg-card p-4 text-left transition-colors disabled:cursor-not-allowed ${
    selected ? "border-border-hover bg-surface-hover" : "border-border-faint hover:border-border"
  } ${disabled ? "opacity-50" : ""}`;

export default function DeployWizard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [sshKeys, setSshKeys] = useState<SshKey[]>([]);
  const [planId, setPlanId] = useState<string | null>(null);
  const [imageType, setImageType] = useState<"os" | "app">("os");
  const [os, setOs] = useState<string | null>(null);
  const [authMethod, setAuthMethod] = useState<"ssh-key" | "password">("ssh-key");
  const [rootPassword, setRootPassword] = useState("");
  const [customPassword, setCustomPassword] = useState("");
  const [passwordCopied, setPasswordCopied] = useState(false);
  const [keyId, setKeyId] = useState<string | null>(null);
  const [hostname, setHostname] = useState("");
  const [hostnameTaken, setHostnameTaken] = useState(false);
  const [hostnameChecking, setHostnameChecking] = useState(false);
  const [hostnameReason, setHostnameReason] = useState<string | null>(null);
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [provisioning, setProvisioning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [payWith] = useState<"checkout">("checkout");
  const [deploying, setDeploying] = useState(false);
  const [pollInstanceId, setPollInstanceId] = useState<string | null>(null);
  const [waitlisted, setWaitlisted] = useState(false);
  const [longWait, setLongWait] = useState(false);
  const [optimisticInstanceId, setOptimisticInstanceId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [sshInfoOpen, setSshInfoOpen] = useState(false);
  // Marketplace: BYO vs managed deps, catalog secrets, and free-form external keys.
  const [depMode, setDepMode] = useState<Record<string, "self" | "managed">>({});
  const [depEnv, setDepEnv] = useState<Record<string, string>>({});
  const [appEnv, setAppEnv] = useState<Record<string, string>>({});
  const [extraKeys, setExtraKeys] = useState<Array<{ id: string; key: string; value: string }>>([]);
  // Tracks app env keys the user has manually edited so auto-fill never overwrites them.
  const touchedEnv = useRef<Set<string>>(new Set());

  // Preselect marketplace app from ?imageType=app&app=<slug>&plan=<id>
  // Depends on the individual string values (not the searchParams object,
  // which is a new reference every render and would clobber manual UI
  // selections every time the component re-renders — causing every app
  // to deploy as whatever app was in the URL on first load).
  const appParam = searchParams.get("app");
  const typeParam = searchParams.get("imageType");
  const planParam = searchParams.get("plan");
  useEffect(() => {
    if (typeParam === "app" || appParam) setImageType("app");
    if (appParam && platformBySlug(appParam)) setOs(appParam);
    if (planParam) setPlanId(planParam);
  }, [appParam, typeParam, planParam]);

  // Reset secrets / deps when the selected marketplace app changes.
  useEffect(() => {
    touchedEnv.current.clear();
    if (imageType !== "app" || !os) {
      setDepMode({});
      setDepEnv({});
      setAppEnv({});
      setExtraKeys([]);
      return;
    }
    const platform = platformBySlug(os);
    const deps = platform?.dependencies ?? [];
    setDepMode((prev) => {
      const next: Record<string, "self" | "managed"> = {};
      for (const d of deps) next[d.key] = prev[d.key] ?? "self";
      return next;
    });
    setDepEnv((prev) => {
      const wanted = new Set(deps.map((d) => d.envKey));
      const next: Record<string, string> = {};
      for (const [k, v] of Object.entries(prev)) if (wanted.has(k)) next[k] = v;
      return next;
    });
    setAppEnv((prev) => {
      const wanted = new Set((platform?.envVars ?? []).map((e) => e.key));
      const next: Record<string, string> = {};
      for (const [k, v] of Object.entries(prev)) if (wanted.has(k)) next[k] = v;
      return next;
    });
  }, [imageType, os]);

  // Auto-fill Rakazo's required secrets when the app is selected.
  // Secrets are generated once and kept unless the user clears them.
  // RAKAZO_PUBLIC_URL / RAKAZO_HOST stay in sync with the hostname unless
  // the user has manually edited them.
  useEffect(() => {
    if (imageType !== "app" || os !== "rakazo") return;
    setAppEnv((prev) => {
      const next = { ...prev };
      const base = hostname.trim().toLowerCase() || "instance";
      const publicUrl = `https://${base}.nairacloud.xyz`;
      const host = `${base}.nairacloud.xyz`;
      if (!touchedEnv.current.has("BETTER_AUTH_SECRET") && !next.BETTER_AUTH_SECRET?.trim()) {
        next.BETTER_AUTH_SECRET = generateSecret(32);
      }
      if (!touchedEnv.current.has("ENCRYPTION_KEY") && !next.ENCRYPTION_KEY?.trim()) {
        next.ENCRYPTION_KEY = generateSecret(32);
      }
      if (!touchedEnv.current.has("SCREEN_PROXY_SECRET") && !next.SCREEN_PROXY_SECRET?.trim()) {
        next.SCREEN_PROXY_SECRET = generateSecret(32);
      }
      if (!touchedEnv.current.has("RAKAZO_PUBLIC_URL")) {
        next.RAKAZO_PUBLIC_URL = publicUrl;
      }
      if (!touchedEnv.current.has("RAKAZO_HOST")) {
        next.RAKAZO_HOST = host;
      }
      return next;
    });
  }, [imageType, os, hostname]);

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
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  const planById = (id: string) => plans.find((p) => p.id === id);

  const hostnameFormatValid =
    !/[^a-z0-9-]/.test(hostname.trim()) &&
    hostname.trim().length >= 3 &&
    hostname.trim().length <= 24;
  const hostnameInvalid = !hostnameFormatValid || hostnameTaken;
  const plan = planById(planId ?? "");
  const selectedPlatform = imageType === "app" && os ? platformBySlug(os) : undefined;
  const fit =
    selectedPlatform && plan ? planFit(selectedPlatform, plan, plans) : null;
  const appDeps = selectedPlatform?.dependencies ?? [];
  const appEnvVars = selectedPlatform?.envVars ?? [];
  const managedServices = appDeps
    .filter((d) => d.managed && depMode[d.key] === "managed")
    .map((d) => d.key);
  const extraUsd = managedDependencyCostUsd(appDeps, managedServices);
  const unresolvedDeps = appDeps.filter(
    (d) => d.required && depMode[d.key] !== "managed" && !(depEnv[d.envKey] ?? "").trim(),
  );
  const unresolvedEnvVars = appEnvVars.filter(
    (e) => e.required && !(appEnv[e.key] ?? "").trim(),
  );
  const buildEnvPayload = (): Record<string, string> => {
    const env: Record<string, string> = {};
    for (const d of appDeps) {
      if (d.managed && depMode[d.key] === "managed") continue;
      const value = (depEnv[d.envKey] ?? "").trim();
      if (value) env[d.envKey] = value;
    }
    for (const e of appEnvVars) {
      const value = (appEnv[e.key] ?? "").trim();
      if (value) env[e.key] = value;
    }
    for (const row of extraKeys) {
      const key = row.key.trim();
      const value = row.value.trim();
      if (key && value) env[key] = value;
    }
    return env;
  };

  // Debounced availability probe so the wizard tells the user a hostname is
  // taken before they hit "Pay & Deploy" and get a 409.
  useEffect(() => {
    const h = hostname.trim().toLowerCase();
    if (!h || !hostnameFormatValid) {
      setHostnameTaken(false);
      setHostnameChecking(false);
      setHostnameReason(null);
      return;
    }
    setHostnameChecking(true);
    setHostnameReason(null);
    const timer = window.setTimeout(async () => {
      try {
        const res = (await api().get(
          `/v1/instances/hostname/${encodeURIComponent(h)}/available`,
        )) as { available?: boolean; reason?: string };
        if (res.available) {
          setHostnameTaken(false);
        } else {
          setHostnameTaken(true);
          setHostnameReason(res.reason ?? "Hostname is not available");
        }
      } catch {
        // Network failure shouldn't block the deploy; the server re-validates.
        setHostnameTaken(false);
      } finally {
        setHostnameChecking(false);
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [hostname, hostnameFormatValid]);

  const canDeploy =
    planId !== null &&
    plan?.status === "ACTIVE" &&
    os !== null &&
    (authMethod === "password" ? rootPassword.length >= 8 : keyId !== null) &&
    !hostnameInvalid &&
    !hostnameChecking &&
    unresolvedDeps.length === 0 &&
    unresolvedEnvVars.length === 0;

  const missingStep = (): string | null => {
    if (planId === null || !plan || plan.status !== "ACTIVE") return "Select an available plan to continue.";
    if (os === null) return imageType === "app" ? "Choose a marketplace app to continue." : "Choose an operating system to continue.";
    if (authMethod === "ssh-key" && keyId === null) return "Add or select an SSH key to continue.";
    if (authMethod === "password" && rootPassword.length < 8) return "Generate or enter a root password (min 8 chars with a letter, number and symbol) to continue.";
    if (hostnameInvalid) {
      if (hostnameTaken) return hostnameReason || "Hostname is already taken";
      return "Enter a valid hostname (3-24 lowercase letters, numbers, or hyphens).";
    }
    if (unresolvedDeps.length > 0) {
      return `Set up ${unresolvedDeps[0]!.label}: paste your connection details or let NairaCloud host it.`;
    }
    if (unresolvedEnvVars.length > 0) {
      return `Add required key ${unresolvedEnvVars[0]!.key} before deploying.`;
    }
    return null;
  };

  const imageSlug = () => {
    if (!os) return null;
    if (imageType === "os") return OS_SLUG[os] ?? null;
    return platformBySlug(os)?.slug ?? null;
  };

  // Must stay above any conditional return — changing hook count when loading flips crashes the page.
  useEffect(() => {
    const activeId = pollInstanceId ?? optimisticInstanceId;
    if (!provisioning || !activeId) return;
    if (progress < PROVISION_STEPS.length - 1) {
      // Staged, deliberately slow progress so the provisioning page shows
      // real work being done (~60s across the four steps) instead of flashing
      // past in under a second.
      const stepMs = progress === 0 ? 15000 : 18000;
      const t = setTimeout(() => setProgress((p) => p + 1), stepMs);
      return () => clearTimeout(t);
    }
    let cancelled = false;
    let polls = 0;
    const tick = async () => {
      try {
        polls += 1;
        if (polls === 10) setLongWait(true);
        const inst = (await api().get(`/v1/instances/${activeId}`)) as { status: string };
        if (cancelled) return;
        const s = (inst.status ?? "").toUpperCase();
        if (s === "RUNNING" || s === "BOOTING" || s === "STOPPED") {
          setProgress(PROVISION_STEPS.length);
          toast.success(`Instance ${hostname.trim()} is provisioning`);
          router.push(`/dashboard/instances/${activeId}`);
          return;
        }
        if (s === "ERROR") {
          toast.error("Provisioning failed");
          setProvisioning(false);
          setOptimisticInstanceId(null);
          return;
        }
        if (s === "WAITLISTED") {
          setWaitlisted(true);
          setProvisioning(false);
          setOptimisticInstanceId(null);
          return;
        }
        // Stuck in CREATING past the polling window: surface it instead of
        // spinning forever. The cluster safety net (creating-sweep) usually
        // re-queues within 5 minutes; this just stops the hang.
        if (polls > 60) {
          toast.error("Instance is taking longer than expected — it's still being provisioned. Refresh the page to check again.");
          setProvisioning(false);
          setOptimisticInstanceId(null);
          return;
        }
        setTimeout(() => void tick(), 2500);
      } catch {
        if (cancelled) return;
        if (polls > 60) {
          toast.error("Instance is taking longer than expected — it's still being provisioned. Refresh the page to check again.");
          setProvisioning(false);
          setOptimisticInstanceId(null);
          return;
        }
        // Keep polling through transient API blips so the status still
        // refreshes instead of freezing on the first error.
        setTimeout(() => void tick(), 2500);
      }
    };
    void tick();
    return () => {
      cancelled = true;
    };
  }, [provisioning, pollInstanceId, optimisticInstanceId, progress, hostname, router]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-9 w-32" />
        </div>
        <CardSkeleton lines={4} />
        <CardSkeleton lines={4} />
        <CardSkeleton lines={4} />
        <CardSkeleton lines={4} />
      </div>
    );
  }

  const deploy = async () => {
    if (!canDeploy || !plan || !os || deploying) return;
    const image = imageSlug();
    if (!image) {
      toast.error(imageType === "app" ? "That marketplace image is not available yet" : "Invalid OS image");
      return;
    }
    if (fit?.status === "too-small") {
      toast.error(fit.message);
      return;
    }

    // Optimistic rendering: show the provisioning UI immediately so the user
    // gets instant feedback instead of waiting for the API round-trip.
    const tempId = `opt-${Date.now()}`;
    setOptimisticInstanceId(tempId);
    setProgress(0);
    setProvisioning(true);
    setDeploying(true);
    try {
      const env = imageType === "app" ? buildEnvPayload() : {};
      const buildPayload = (includeExtras: boolean) => ({
        planId: plan.id,
        hostname: hostname.trim(),
        image,
        imageType,
        authMethod,
        sshKeyId: authMethod === "ssh-key" ? keyId : undefined,
        rootPassword: authMethod === "password" ? rootPassword : undefined,
        payWith: plan.priceNgn === 0 ? undefined : payWith,
        ...(includeExtras && Object.keys(env).length ? { env } : {}),
        ...(includeExtras && managedServices.length ? { managedServices } : {}),
      });
      let res: { instance?: { id: string } | null; next?: CreateNext };
      try {
        res = (await api().post("/v1/instances", buildPayload(true))) as {
          instance?: { id: string } | null;
          next?: CreateNext;
        };
      } catch (e) {
        // Older control planes reject unknown props (forbidNonWhitelisted);
        // retry without the new env/managedServices fields.
        res = (await api().post("/v1/instances", buildPayload(false))) as {
          instance?: { id: string } | null;
          next?: CreateNext;
        };
      }

      const next = res.next;
      if (!next) {
        setProvisioning(false);
        setOptimisticInstanceId(null);
        toast.error("Unexpected deploy response");
        return;
      }

      if (next.action === "fund_required") {
        setProvisioning(false);
        setOptimisticInstanceId(null);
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
            payWith: "checkout",
            env,
            managedServices,
          }),
        );
        toast.message("Payment failed or cancelled. You can try again.");
        return;
      }

      if (next.action === "checkout") {
        setProvisioning(false);
        setOptimisticInstanceId(null);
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

      // provisioning — reconcile optimistic state with the real instance id.
      const instanceId = res.instance?.id;
      if (!instanceId) {
        setProvisioning(false);
        setOptimisticInstanceId(null);
        toast.error("Instance id missing after deploy");
        return;
      }
      setPollInstanceId(instanceId);
      setOptimisticInstanceId(null);
      setProgress(0);
      setProvisioning(true);
    } catch (err) {
      // Roll back optimistic state on any error.
      setProvisioning(false);
      setOptimisticInstanceId(null);
      if (err instanceof ApiError) {
        if (err.code === "HOSTNAME_TAKEN" || err.code === "HOST_IN_USE") {
          setHostnameTaken(true);
          setHostnameReason(err.message);
          setHostnameChecking(false);
          toast.error(`Hostname taken: ${err.message}`);
          return;
        }
        if (err.code === "NO_CAPACITY") {
          setWaitlisted(true);
          return;
        }
        toast.error(err.message);
        return;
      }
      toast.error("Unexpected error");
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
      <section className="mx-auto max-w-xl pt-8">
        <DashCard className="p-6">
          <h2 className="text-2xl font-medium tracking-tight text-white">Instance queued</h2>
          <p className="mt-3 text-sm leading-relaxed text-text-muted">
            <span className="font-mono text-accent">{hostname.trim()}</span> was added to the deployment queue. It
            will be provisioned automatically as soon as we can place it — you&apos;ll get an email when it boots.
          </p>
          <LinkButton href="/dashboard/instances" variant="secondary" className="mt-6">
            Back to instances
          </LinkButton>
        </DashCard>
      </section>
    );
  }

  if (provisioning) {
    return (
      <section className="mx-auto max-w-xl pt-8">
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
    <div className="space-y-6">
      <div>
        <button
          type="button"
          onClick={() => router.push("/dashboard/instances")}
          className="mb-3 inline-flex items-center gap-1.5 text-sm text-text-muted transition-colors hover:text-white"
        >
          <ArrowLeft size={14} /> Back to Instances
        </button>
        <PageHeader
          eyebrow="Compute"
          title="Deploy cluster"
          description="Create a cluster, optionally install a marketplace app, and set secrets or extra services."
        />
      </div>

      <div className="flex flex-col gap-8 lg:flex-row">
        <div className="flex-1 space-y-8">
          <StepSection title="1. Choose plan">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {plans.map((p: Plan) => {
                const disabled = p.status !== "ACTIVE";
                const selected = planId === p.id;
                const limited = p.status === "LIMITED";
                return (
                  <div key={p.id} className="relative">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={disabled}
                      onClick={() => setPlanId(p.id)}
                      className={selectClass(selected, disabled)}
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <h3 className="text-sm font-medium text-white">{p.name}</h3>
                        {p.name === "STARTER" && (
                          <span className="rounded-[4px] bg-accent/15 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-accent">
                            Popular
                          </span>
                        )}
                      </div>
                      <p className="mb-2 font-mono text-xs text-text-muted">
                        {p.cpu} vCPU · {p.ramMb / 1024}GB RAM · {p.storageGb}GB NVMe
                      </p>
                      <p>
                        <PriceTag amount={p.priceNgn} className="text-[18px] font-medium text-white" />
                        <span className="text-xs text-text-muted"> / mo</span>
                      </p>
                    </button>
                    {limited && (
                      <div className="mt-2">
                        <CapacityBanner plan={p.name} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </StepSection>

          <StepSection title="2. Choose image">
            <div className="mb-3">
              <SegmentedControl
                value={imageType}
                onChange={(v) => setImageType(v)}
                options={[
                  { value: "os", label: "Operating System" },
                  { value: "app", label: "Marketplace" },
                ]}
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {imageType === "os"
                ? OSES.map((o) => (
                    <button
                      key={o}
                      type="button"
                      role="radio"
                      aria-checked={os === o}
                      onClick={() => setOs(o)}
                      className={selectClass(os === o)}
                    >
                      <span className="font-mono text-sm font-medium text-white">{o}</span>
                    </button>
                  ))
                : PLATFORMS.map((a) => (
                    <button
                      key={a.slug}
                      type="button"
                      role="radio"
                      aria-checked={os === a.slug}
                      onClick={() => setOs(a.slug)}
                      className={`${selectClass(os === a.slug)} flex items-start gap-3`}
                    >
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border-subtle bg-surface">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={a.logo} alt="" width={16} height={16} className="h-4 w-4 object-contain" />
                      </div>
                      <div className="min-w-0">
                        <span className="block truncate text-sm font-medium text-white">{a.name}</span>
                        <span className="mt-0.5 block text-xs text-text-muted">
                          {ramLabel(a.minRamMb)} min · {a.description}
                        </span>
                      </div>
                    </button>
                  ))}
            </div>
            {imageType === "app" ? (
              <p className="mt-3 text-xs text-text-muted">
                Apps install into a cluster. The cluster main site stays{" "}
                <span className="font-mono text-text-secondary">
                  {hostname || "name"}.nairacloud.xyz
                </span>
                ; the app gets a short id URL like{" "}
                <span className="font-mono text-text-secondary">
                  a3f2-{hostname || "name"}.nairacloud.xyz
                </span>
                .
              </p>
            ) : null}
            {fit && fit.status !== "good" ? (
              <p
                className={`mt-3 text-xs ${fit.status === "too-small" ? "text-danger" : "text-warn"}`}
              >
                {fit.message}
              </p>
            ) : null}
          </StepSection>

          <StepSection title="3. Configure access">
            <div className="mb-4">
              <SegmentedControl
                value={authMethod}
                onChange={(v) => setAuthMethod(v)}
                options={[
                  { value: "password", label: "Root password" },
                  { value: "ssh-key", label: "SSH key" },
                ]}
              />
            </div>

            <div className="flex items-center justify-between mb-4">
              <SecondaryButton
                onClick={() => setSshInfoOpen(true)}
                className="h-8 px-2 text-xs"
              >
                <Info size={13} /> Connection info
              </SecondaryButton>
            </div>

            {authMethod === "password" ? (
              <div className="space-y-3">
                <DashCard>
                  <p className="mb-2 text-xs text-text-muted">Your root password</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="min-w-0 flex-1 truncate rounded-sm border border-border-subtle bg-bg px-3 py-2 font-mono text-sm text-accent">
                      {rootPassword || "…"}
                    </code>
                    <SecondaryButton
                      className="h-8 text-xs"
                      onClick={() => {
                        if (!rootPassword) return;
                        void navigator.clipboard.writeText(rootPassword).then(() => {
                          setPasswordCopied(true);
                          setTimeout(() => setPasswordCopied(false), 1500);
                        });
                      }}
                    >
                      <Copy size={13} /> {passwordCopied ? "Copied" : "Copy"}
                    </SecondaryButton>
                    <SecondaryButton
                      className="h-8 text-xs"
                      onClick={() => {
                        setRootPassword(generateRootPassword());
                        setCustomPassword("");
                        setPasswordCopied(false);
                      }}
                    >
                      Regenerate
                    </SecondaryButton>
                  </div>
                  <div className="mt-3">
                    <label className="mb-1 block text-xs font-medium uppercase tracking-wider text-text-muted">
                      Or set your own password
                    </label>
                    <input
                      type="password"
                      value={customPassword}
                      onChange={(e) => {
                        const v = e.target.value;
                        setCustomPassword(v);
                        setRootPassword(v);
                        setPasswordCopied(false);
                      }}
                      placeholder="Min 8 characters (letter, number + symbol)"
                      spellCheck={false}
                      className="w-full rounded-sm border border-border bg-control px-3 py-2 font-mono text-sm text-text focus:border-accent focus:outline-none"
                    />
                    {customPassword.length > 0 && customPassword.length < 8 && (
                      <p className="mt-1 text-xs text-danger">Password must be at least 8 characters with a letter, number and symbol.</p>
                    )}
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-text-muted">
                    Save this password somewhere safe — it will be shown on the instance page after boot so you can copy it again. You&apos;ll connect with{" "}
                    <code className="font-mono text-text-secondary">ssh root@&lt;public-ip&gt; -p &lt;port&gt;</code>.
                  </p>
                </DashCard>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-text-muted">
                  Add a public key and we never store the private half, or switch to a root password above.
                </p>

                {sshKeys.map((k) => (
                  <label
                    key={k.id}
                    className={`flex cursor-pointer items-center gap-3 rounded-md border bg-card px-4 py-3 transition-colors ${
                      keyId === k.id ? "border-border-hover bg-surface-hover" : "border-border-faint hover:border-border"
                    }`}
                  >
                    <input
                      type="radio"
                      name="sshkey"
                      checked={keyId === k.id}
                      onChange={() => setKeyId(k.id)}
                      className="h-3.5 w-3.5 cursor-pointer accent-accent"
                    />
                    <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:justify-between">
                      <span className="block text-sm font-medium text-white">{k.name}</span>
                      <span className="mt-1 block truncate font-mono text-xs text-text-muted sm:mt-0">{k.fingerprint}</span>
                    </span>
                  </label>
                ))}

                <SecondaryButton onClick={() => setShowKeyModal(true)} className="w-full sm:w-auto">
                  <Plus size={14} /> Generate or add SSH key
                </SecondaryButton>
              </div>
            )}
          </StepSection>

          <StepSection title="4. Configure hostname">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="flex h-9 items-center rounded-sm border border-border-secondary bg-control px-3 focus-within:border-border-hover">
                <input
                  id="hostname"
                  value={hostname}
                  onChange={(e) => setHostname(e.target.value.toLowerCase())}
                  spellCheck={false}
                  autoComplete="off"
                  placeholder="production-api"
                  className="w-full bg-transparent py-2 font-mono text-sm text-text focus:outline-none sm:w-64"
                />
                <span className="font-mono text-sm text-text-muted">.nairacloud.xyz</span>
              </div>
            </div>
            <p className="mt-2 text-sm text-text-muted">
              Your default site will be{" "}
              <span className="font-mono text-text">{hostname || "your-name"}.nairacloud.xyz</span>. Additional site
              labels appear before the instance name, for example{" "}
              <span className="font-mono text-text">api-{hostname || "your-name"}.nairacloud.xyz</span>.
            </p>
{hostname && hostnameInvalid && (
            <p role="alert" className="mt-2 flex items-center gap-1.5 text-sm text-danger">
              <span className="h-1.5 w-1.5 rounded-full bg-danger" />
              {hostnameChecking ? "Checking availability…" : (hostnameReason || "Must be 3-24 lowercase letters, numbers, or hyphens. No spaces.")}
            </p>
          )}
          {hostname && !hostnameInvalid && !hostnameChecking && (
            <p role="status" className="mt-2 flex items-center gap-1.5 text-sm text-success">
              <span className="h-1.5 w-1.5 rounded-full bg-success" />
              {hostname}.nairacloud.xyz is available
            </p>
          )}
          </StepSection>

          {imageType === "app" && selectedPlatform ? (
            <StepSection title="5. Get the app ready">
              <p className="mb-4 text-xs text-text-muted">
                Add secrets and external keys {selectedPlatform.name} needs, and choose how to
                run any extra services (your own connection string, or let us host it).
              </p>

              <DashCard className="mb-4 space-y-3 p-4">
                  <h3 className="text-sm font-medium text-white">Secrets &amp; external keys</h3>
                  <p className="text-xs text-text-muted">
                    API keys, admin passwords, and signing secrets. Stored encrypted and injected
                    when the app starts.
                  </p>
                  {appEnvVars.map((ev) => (
                    <label key={ev.key} className="block">
                      <span className="mb-1 flex items-center gap-2 text-[10px] font-medium uppercase tracking-wider text-text-muted">
                        <span className="font-mono text-text-secondary">{ev.key}</span>
                        {ev.required ? (
                          <span className="rounded bg-danger/15 px-1.5 py-0.5 text-[9px] text-danger">Required</span>
                        ) : (
                          <span className="rounded bg-surface px-1.5 py-0.5 text-[9px] text-text-muted">Optional</span>
                        )}
                      </span>
                      <input
                        type="password"
                        autoComplete="off"
                        spellCheck={false}
                        value={appEnv[ev.key] ?? ""}
                        onChange={(e) => {
                          touchedEnv.current.add(ev.key);
                          setAppEnv((s) => ({ ...s, [ev.key]: e.target.value }));
                        }}
                        placeholder={ev.placeholder ?? "••••••••"}
                        className="w-full rounded-sm border border-border bg-control px-3 py-2 font-mono text-sm text-text focus:border-accent focus:outline-none"
                      />
                      {ev.hint ? <span className="mt-1 block text-[11px] text-text-muted">{ev.hint}</span> : null}
                      {ev.required && !(appEnv[ev.key] ?? "").trim() ? (
                        <span className="mt-1 block text-[11px] text-warn">Required before deploy.</span>
                      ) : null}
                    </label>
                  ))}

                  {extraKeys.map((row) => (
                    <div key={row.id} className="flex flex-col gap-2 sm:flex-row sm:items-start">
                      <input
                        value={row.key}
                        onChange={(e) =>
                          setExtraKeys((rows) =>
                            rows.map((r) => (r.id === row.id ? { ...r, key: e.target.value } : r)),
                          )
                        }
                        placeholder="ENV_KEY"
                        spellCheck={false}
                        autoComplete="off"
                        className="w-full rounded-sm border border-border bg-control px-3 py-2 font-mono text-sm text-text focus:border-accent focus:outline-none sm:w-44"
                      />
                      <input
                        type="password"
                        value={row.value}
                        onChange={(e) =>
                          setExtraKeys((rows) =>
                            rows.map((r) => (r.id === row.id ? { ...r, value: e.target.value } : r)),
                          )
                        }
                        placeholder="value"
                        spellCheck={false}
                        autoComplete="off"
                        className="min-w-0 flex-1 rounded-sm border border-border bg-control px-3 py-2 font-mono text-sm text-text focus:border-accent focus:outline-none"
                      />
                      <SecondaryButton
                        className="h-9 shrink-0 px-2"
                        onClick={() => setExtraKeys((rows) => rows.filter((r) => r.id !== row.id))}
                      >
                        <Trash size={14} />
                      </SecondaryButton>
                    </div>
                  ))}

                  <SecondaryButton
                    className="w-full sm:w-auto"
                    onClick={() =>
                      setExtraKeys((rows) => [
                        ...rows,
                        { id: `${Date.now()}-${rows.length}`, key: "", value: "" },
                      ])
                    }
                  >
                    <Plus size={14} /> Add external key
                  </SecondaryButton>
                </DashCard>

              {appDeps.length > 0 ? (
                <DashCard className="space-y-4 p-4">
                  <div>
                    <h3 className="text-sm font-medium text-white">Extra services</h3>
                    <p className="mt-1 text-xs text-text-muted">
                      {selectedPlatform.name} needs these. Bring your own connection details, or
                      let us host each one for a monthly fee on top of the plan.
                    </p>
                  </div>
                  {appDeps.map((d) => {
                    const mode = depMode[d.key] ?? "self";
                    const value = depEnv[d.envKey] ?? "";
                    const missing = d.required && mode === "self" && !value.trim();
                    return (
                      <div key={d.key} className="rounded-md border border-border-faint p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-mono text-sm text-white">{d.label}</p>
                            {d.hint ? <p className="text-[11px] text-text-muted">{d.hint}</p> : null}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            <button
                              type="button"
                              onClick={() => setDepMode((m) => ({ ...m, [d.key]: "self" }))}
                              className={`rounded-full border px-3 py-1 font-mono text-[11px] transition-colors ${
                                mode === "self"
                                  ? "border-accent bg-accent/10 text-accent"
                                  : "border-border-faint text-text-secondary hover:border-border-hover"
                              }`}
                            >
                              I&apos;ll provide it
                            </button>
                            <button
                              type="button"
                              disabled={!d.managed}
                              onClick={() => setDepMode((m) => ({ ...m, [d.key]: "managed" }))}
                              className={`rounded-full border px-3 py-1 font-mono text-[11px] transition-colors disabled:opacity-40 ${
                                mode === "managed"
                                  ? "border-accent bg-accent/10 text-accent"
                                  : "border-border-faint text-text-secondary hover:border-border-hover"
                              }`}
                            >
                              Host it for me
                              {d.managedPriceUsd ? ` · ₦${Math.round((d.managedPriceUsd ?? 0) * 1332).toLocaleString("en-NG")}/mo` : ""}
                            </button>
                          </div>
                        </div>
                        {mode === "self" ? (
                          <label className="mt-3 block">
                            <span className="text-[10px] font-medium uppercase tracking-wider text-text-muted">
                              {d.envKey}
                            </span>
                            <input
                              type="password"
                              autoComplete="off"
                              spellCheck={false}
                              value={value}
                              onChange={(e) =>
                                setDepEnv((s) => ({ ...s, [d.envKey]: e.target.value }))
                              }
                              placeholder={d.placeholder ?? "postgres://user:password@host:5432/db"}
                              className="mt-1 w-full rounded-sm border border-border bg-control px-3 py-2 font-mono text-sm text-text focus:border-accent focus:outline-none"
                            />
                            {missing ? (
                              <span className="mt-1 block text-[11px] text-warn">
                                {d.managed
                                  ? `Required — paste your ${d.label} connection string, or choose “Host it for me”.`
                                  : `Required — enter a value for ${d.envKey}.`}
                              </span>
                            ) : null}
                          </label>
                        ) : (
                          <p className="mt-2 text-[11px] text-text-muted">
                            We&apos;ll provision {d.label} and bill ₦{Math.round((d.managedPriceUsd ?? 0) * 1332).toLocaleString("en-NG")}
                            /mo on top of the plan. The connection string is generated and injected
                            automatically.
                          </p>
                        )}
                      </div>
                    );
                  })}
                </DashCard>
              ) : (
                <p className="text-xs text-text-muted">
                  {selectedPlatform.name} has no required extra services — secrets above are enough.
                </p>
              )}
            </StepSection>
          ) : null}
        </div>

        <div className="shrink-0 lg:w-80">
          <DashCard className="sticky top-24 space-y-0">
            <h2 className="mb-4 text-xs font-medium uppercase tracking-wider text-text-muted">Configuration summary</h2>

            <dl className="space-y-0 divide-y divide-border-faint text-sm">
              <SummaryRow label="Plan" value={plan ? plan.name : "Not selected"} />
              <SummaryRow
                label={imageType === "app" ? "App" : "OS"}
                value={selectedPlatform?.name ?? os ?? "Not selected"}
              />
              <SummaryRow label="Cluster" value={hostname && !hostnameInvalid ? hostname : "Pending"} />
              <SummaryRow
                label="Main site"
                value={
                  hostname && !hostnameInvalid ? `${hostname}.nairacloud.xyz` : "Pending"
                }
              />
              {imageType === "app" ? (
                <SummaryRow
                  label="App URL"
                  value={
                    hostname && !hostnameInvalid
                      ? `{id}-${hostname}.nairacloud.xyz`
                      : "Assigned on deploy"
                  }
                />
              ) : null}
              <SummaryRow
                label="Access"
                value={
                  authMethod === "password"
                    ? rootPassword
                      ? "Root password"
                      : "Not set"
                    : sshKeys.find((k) => k.id === keyId)?.name ?? "Not selected"
                }
              />
              {imageType === "app" && managedServices.length > 0 ? (
                <SummaryRow
                  label="Managed services"
                  value={managedServices.join(", ")}
                />
              ) : null}
              {imageType === "app" && (Object.keys(appEnv).length > 0 || extraKeys.some((r) => r.key.trim())) ? (
                <SummaryRow
                  label="Secrets"
                  value={`${
                    appEnvVars.filter((e) => (appEnv[e.key] ?? "").trim()).length +
                    extraKeys.filter((r) => r.key.trim() && r.value.trim()).length
                  } set`}
                />
              ) : null}
            </dl>

            <div className="mt-6 border-t border-border-subtle pt-4">
              <div className="mb-1 flex items-end justify-between">
                <span className="text-sm text-text-muted">Plan</span>
                <span className="font-mono text-sm text-white">
                  {plan ? <PriceTag amount={plan.priceNgn} /> : "—"}
                </span>
              </div>
              {extraUsd > 0 ? (
                <div className="mb-1 flex items-end justify-between">
                  <span className="text-sm text-text-muted">Managed services</span>
                  <span className="font-mono text-sm text-white">₦{Math.round(extraUsd * 1332).toLocaleString("en-NG")}/mo</span>
                </div>
              ) : null}
              <div className="mb-4 flex items-end justify-between">
                <span className="text-sm text-text-muted">Total</span>
                <span className="font-mono text-2xl font-medium tracking-tight text-white">
                  {plan ? <PriceTag amount={plan.priceNgn} /> : "₦0"}
                </span>
              </div>

              <div className="mb-4">
                <p className="text-xs text-text-muted">
                  Payment is processed securely by Paystack via card.
                </p>
              </div>

              <PrimaryButton
                className="w-full"
                disabled={deploying || provisioning}
                onClick={() => {
                  const missing = missingStep();
                  if (missing) {
                    toast.error(missing);
                    return;
                  }
                  void deploy();
                }}
              >
                {deploying ? "Starting…" : "Pay & Deploy"} <ArrowRight size={14} weight="bold" />
              </PrimaryButton>
              <p className="mt-3 text-center text-xs text-text-muted">
                {plan && plan.priceNgn === 0
                  ? "Free plan — no payment required."
                  : "You will complete Paystack checkout; redirect is not success."}
              </p>
            </div>
          </DashCard>
        </div>
      </div>

      <SshInfoDialog open={sshInfoOpen} onClose={() => setSshInfoOpen(false)} />
      <AddSshKeyDialog open={showKeyModal} onSave={addDeployedKey} onClose={() => setShowKeyModal(false)} />
    </div>
  );
}

function StepSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-sm font-medium text-white">{title}</h2>
      {children}
    </section>
  );
}

function InfoTip({ text }: { text: string }) {
  return (
    <span className="group relative inline-flex items-center">
      <button
        type="button"
        className="ml-1.5 inline-flex h-4 w-4 items-center justify-center rounded-full text-text-muted transition-colors hover:text-text"
        aria-label="More info"
      >
        <Info size={12} weight="bold" />
      </button>
      <span className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-56 -translate-x-1/2 rounded-md border border-border bg-popover px-2.5 py-1.5 text-xs text-text opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
        {text}
        <span className="absolute left-1/2 top-full -translate-x-1/2 border-4 border-transparent border-t-popover" />
      </span>
    </span>
  );
}

function SshInfoDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 md:p-6" role="dialog" aria-modal="true">
      <div className="bg-card rounded-lg border border-border p-6 max-w-2xl w-full max-h-[85vh] overflow-y-auto shadow-2xl">
        <div className="flex items-start justify-between gap-3 mb-6">
          <h2 className="text-sm font-medium text-white">SSH &amp; connection info</h2>
          <button type="button" onClick={onClose} className="rounded-sm p-1 text-text-muted hover:text-white transition-colors">
            <X size={16} weight="bold" />
          </button>
        </div>

        <div className="space-y-6">
          <div>
            <h3 className="flex items-center text-xs font-medium uppercase tracking-wider text-text-muted mb-2">
              Connection
              <InfoTip text="The public IP address of the node hosting this cluster." />
            </h3>
            <div className="flex items-center gap-2">
              <span className="font-mono text-cyan-400">62.171.155.107</span>
              <span className="text-xs text-text-muted">Public IP of your instance node</span>
            </div>
          </div>

          <div>
            <h3 className="flex items-center text-xs font-medium uppercase tracking-wider text-text-muted mb-2">
              Address
              <InfoTip text="The IP address used to connect to your instance." />
            </h3>
            <div className="flex items-center gap-2">
              <span className="font-mono text-cyan-400">62.171.155.107</span>
            </div>
          </div>

          <div>
            <h3 className="flex items-center text-xs font-medium uppercase tracking-wider text-text-muted mb-2">
              SSH Port
              <InfoTip text="A unique port assigned to this cluster to avoid conflicts on shared nodes." />
            </h3>
            <div className="flex items-center gap-2">
              <span className="font-mono text-emerald-400">22000</span>
              <span className="text-xs text-text-muted">Unique SSH port assigned to this cluster</span>
            </div>
          </div>

          <div>
            <h3 className="flex items-center text-xs font-medium uppercase tracking-wider text-text-muted mb-2">
              SSH Command (works now)
              <InfoTip text="Connect directly with HostKeyAlias to prevent known_hosts collisions when sharing a node IP." />
            </h3>
            <pre className="mt-1 rounded-sm border border-border bg-control px-3 py-2 font-mono text-xs overflow-x-auto">
              <span className="text-violet-400">ssh</span>{" "}
              <span className="text-cyan-400">-o HostKeyAlias=nc-test-main -o StrictHostKeyChecking=accept-new</span>{" "}
              <span className="text-emerald-400">-p 22000</span>{" "}
              <span className="text-amber-400">root@62.171.155.107</span>
            </pre>
            <p className="mt-2 text-xs text-text-muted">
              Use this as-is. <span className="text-cyan-400">HostKeyAlias</span> avoids known_hosts clashes when several clusters share one node IP.
            </p>
          </div>

          <div>
            <h3 className="flex items-center text-xs font-medium uppercase tracking-wider text-text-muted mb-2">
              SSH Copy ID
              <InfoTip text="Copy your public key to the instance for passwordless SSH access." />
            </h3>
            <pre className="mt-1 rounded-sm border border-border bg-control px-3 py-2 font-mono text-xs overflow-x-auto">
              <span className="text-violet-400">ssh-copy-id</span>{" "}
              <span className="text-cyan-400">-i ~/.ssh/id_ed25519.pub -o HostKeyAlias=nc-test-main -o StrictHostKeyChecking=accept-new</span>{" "}
              <span className="text-emerald-400">-p 22000</span>{" "}
              <span className="text-amber-400">root@62.171.155.107</span>
            </pre>
          </div>

          <div>
            <h3 className="flex items-center text-xs font-medium uppercase tracking-wider text-text-muted mb-2">
              Save SSH alias (run once on your laptop)
              <InfoTip text="Add a shorthand in ~/.ssh/config so you can connect with 'ssh nc-test-main'." />
            </h3>
            <pre className="mt-1 rounded-sm border border-border bg-control px-3 py-2 font-mono text-xs overflow-x-auto">
              <span className="text-violet-400">mkdir</span> <span className="text-text-secondary">-p ~/.ssh && chmod 700 ~/.ssh</span><br />
              <span className="text-violet-400">touch</span> <span className="text-text-secondary">~/.ssh/config && chmod 600 ~/.ssh/config</span><br />
              <span className="text-violet-400">tmp</span><span className="text-text-secondary">=$(mktemp) && </span><span className="text-violet-400">awk</span> <span className="text-cyan-400">-v h={'nc-test-main'} {"'BEGIN{s=0} $1==\"Host\" && $2==h{s=1; next} $1==\"Host\"{s=0} !s'"}</span> <span className="text-text-secondary">~/.ssh/config &gt; "$tmp" && mv "$tmp" ~/.ssh/config</span><br />
              <span className="text-violet-400">cat</span>{" "}<span className="text-text-secondary">{">> ~/.ssh/config <<'NC_SSH_EOF'"}</span><br />
              <span className="text-emerald-400">Host</span> <span className="text-cyan-400">nc-test-main</span><br />
              <span className="text-text-secondary">  </span><span className="text-emerald-400">HostName</span> <span className="text-amber-400">62.171.155.107</span><br />
              <span className="text-text-secondary">  </span><span className="text-emerald-400">Port</span> <span className="text-emerald-400">22000</span><br />
              <span className="text-text-secondary">  </span><span className="text-emerald-400">User</span> <span className="text-violet-400">root</span><br />
              <span className="text-text-secondary">  </span><span className="text-emerald-400">HostKeyAlias</span> <span className="text-cyan-400">nc-test-main</span><br />
              <span className="text-text-secondary">  </span><span className="text-emerald-400">StrictHostKeyChecking</span> <span className="text-violet-400">accept-new</span><br />
              <span className="text-text-secondary">NC_SSH_EOF</span>
            </pre>
          </div>

          <div>
            <h3 className="flex items-center text-xs font-medium uppercase tracking-wider text-text-muted mb-2">
              Connect with alias (after setup)
              <InfoTip text="After adding to ~/.ssh/config, connect with this shorthand." />
            </h3>
            <div className="flex items-center gap-2">
              <span className="font-mono text-violet-400">ssh</span>{" "}
              <span className="font-mono text-cyan-400">nc-test-main</span>
              <span className="text-xs text-text-muted">ssh nc-test-main is not a public DNS name — run the setup above first so OpenSSH reads it from ~/.ssh/config.</span>
            </div>
          </div>

          <div>
            <h3 className="flex items-center text-xs font-medium uppercase tracking-wider text-text-muted mb-2">
              Cluster main site (HTTPS)
              <InfoTip text="The public HTTPS endpoint for this cluster." />
            </h3>
            <div className="flex items-center gap-2">
              <a
                href="https://test-main.nairacloud.xyz"
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-cyan-400 underline underline-offset-4 hover:text-cyan-300 transition-colors"
              >
                https://test-main.nairacloud.xyz
              </a>
            </div>
          </div>

          <div>
            <h3 className="flex items-center text-xs font-medium uppercase tracking-wider text-text-muted mb-2">
              Published ports
              <InfoTip text="Ports published on the node/dashboard for this cluster." />
            </h3>
            <div className="flex items-center gap-2">
              <span className="text-xs text-text-muted">See the dashboard for published ports.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-text-muted">{label}</dt>
      <dd className="text-right font-mono text-xs text-white">{value}</dd>
    </div>
  );
}

function Provisioning({ progress, hostname }: { progress: number; hostname: string }) {
  return (
    <div className="mx-auto max-w-2xl py-4">
      {/* Top header */}
      <div className="mb-10 flex items-center gap-4">
        <div className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-border bg-surface">
          <Globe size={32} className="relative z-10 text-white/90" weight="duotone" />
        </div>
        <div>
          <h1 className="text-[24px] font-medium tracking-tight text-white sm:text-[28px]">
            Provision server
          </h1>
          <p className="mt-0.5 text-sm text-text-muted">
            Setting up your virtual server on Nairacloud cloud network.
          </p>
        </div>
      </div>

      {/* Stepper timeline */}
      <div className="space-y-1">
        {PROVISION_STEPS.map((step, i) => {
          const isCompleted = i < progress || progress >= PROVISION_STEPS.length;
          const isActive = i === progress && progress < PROVISION_STEPS.length;

          return (
            <div key={step.id} className="group relative flex items-start gap-5">
              {/* Timeline vertical line & marker */}
              <div className="relative flex flex-col items-center self-stretch">
                {/* Node Circle */}
                <div className="relative z-10 mt-1 flex items-center justify-center">
                  {isCompleted ? (
                    <span className="flex h-5 w-5 items-center justify-center rounded-full border border-accent/60 bg-accent/10 text-accent">
                      <Check size={11} weight="bold" />
                    </span>
                  ) : isActive ? (
                    <span className="relative flex h-5 w-5 items-center justify-center">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent/40 opacity-75" />
                      <span className="relative flex h-5 w-5 items-center justify-center rounded-full border-2 border-accent bg-accent text-black">
                        <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                      </span>
                    </span>
                  ) : (
                    <span className="flex h-5 w-5 items-center justify-center rounded-full border border-border bg-surface" />
                  )}
                </div>

                {/* Vertical Line to Next Step */}
                {i < PROVISION_STEPS.length - 1 && (
                  <div
                    className={`w-[1.5px] flex-1 my-1 transition-colors duration-200 ${
                      i < progress ? "bg-accent/40" : "bg-border"
                    }`}
                  />
                )}
              </div>

              {/* Step Content Card / Row */}
              <div className="flex-1 pb-8">
                {isActive ? (
                  /* Active Step Card - Accent tinted card */
                  <div className="rounded-lg border border-accent/40 bg-accent/10 p-5 ring-1 ring-accent/10">
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-medium text-white">{step.title}</h3>
                      <CircleNotch size={15} className="animate-spin text-accent" />
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-text-muted">
                      {step.description}
                    </p>
                    <div className="mt-4 inline-flex items-center gap-2.5 rounded-lg border border-accent/30 bg-accent/10 px-3.5 py-2 font-mono text-sm text-accent">
                      <span className="h-2 w-2 rounded-full bg-accent animate-pulse" />
                      <span>{step.id === "payment" || step.id === "ready" ? `${hostname}.nairacloud.xyz` : step.detail}</span>
                    </div>
                  </div>
                ) : isCompleted ? (
                  /* Completed Step Card */
                  <div className="rounded-lg border border-border bg-surface p-5">
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-medium text-white">{step.title}</h3>
                      <Check size={15} weight="bold" className="text-success" />
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-text-muted">
                      {step.description}
                    </p>
                    <div className="mt-4 inline-flex items-center gap-2.5 rounded-lg border border-border bg-surface px-3.5 py-2 font-mono text-sm text-text-secondary">
                      <span className="text-sm">🇳🇬</span>
                      <span>{step.id === "payment" || step.id === "ready" ? `${hostname}.nairacloud.xyz` : step.detail}</span>
                    </div>
                  </div>
                ) : (
                  /* Upcoming Step - Subtle unexpanded style */
                  <div className="pt-0.5">
                    <h3 className="text-base font-medium text-text-muted">{step.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-text-muted">
                      {step.description}
                    </p>
                    {step.showActions && (
                      <div className="mt-4 flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          disabled
                          className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-medium text-black opacity-80"
                        >
                          <CaretRight size={12} weight="bold" /> Auto configure
                        </button>
                        <button
                          type="button"
                          disabled
                          className="inline-flex items-center gap-1.5 rounded-full border border-border-secondary bg-surface px-4 py-1.5 text-xs font-medium text-text-secondary opacity-80"
                        >
                          Manual setup
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
