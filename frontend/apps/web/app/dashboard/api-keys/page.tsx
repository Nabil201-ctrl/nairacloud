"use client";

import { useEffect, useState } from "react";
import { Plus, Copy, Key } from "@phosphor-icons/react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  PriceTag,
  cn,
  GridSkeleton,
  Skeleton,
  CardSkeleton,
} from "@nairacloud/ui";
import { api } from "@/lib/api";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DashCard, PageHeader, PrimaryButton, SecondaryButton } from "@/components/dashboard";

type Plan = { id: string; slug: string; name: string; description: string; cpu: number; ramMb: number; storageGb: number; priceNgn: number; status: string };
type ApiKey = { id: string; name: string; prefix: string; createdAt: string; lastUsedAt: string; revoked?: boolean };

export default function ApiKeysPage() {
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [showGenerate, setShowGenerate] = useState(false);
  const [name, setName] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const [k, p] = await Promise.all([
          api().get("/v1/api-keys") as Promise<ApiKey[]>,
          api().get("/v1/plans") as Promise<Plan[]>,
        ]);
        setKeys(k ?? []);
        setPlans(p ?? []);
      } catch (err) {
        console.error("Failed to load api keys", err);
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  const generate = async () => {
    if (!name.trim()) {
      toast.error("Name the key so you can spot it later");
      return;
    }
    // Optimistic: placeholder key shows immediately; roll back on failure.
    const optimisticKey: ApiKey = { id: `opt-${Date.now()}`, name: name.trim(), prefix: "nc_" + name.trim().slice(0, 8), createdAt: new Date().toISOString(), lastUsedAt: undefined as any };
    setKeys((k) => [optimisticKey, ...k]);
    setName("");
    setShowGenerate(false);
    try {
      const key = await api().post("/v1/api-keys", { name: name.trim() }) as ApiKey & { raw: string };
      setKeys((k) => k.map((kk) => (kk.id.startsWith("opt-") ? key : kk)));
      setSecret(key.raw);
    } catch (err) {
      setKeys((k) => k.filter((kk) => !kk.id.startsWith("opt-")));
      toast.error("Generate failed");
    }
  };

  const revoke = async (id: string) => {
    // Optimistic: mark revoked immediately; roll back on failure.
    setKeys((k) => k.map((kk) => (kk.id === id ? { ...kk, revoked: true } : kk)));
    toast.success("Key revoked");
    try {
      await api().del(`/v1/api-keys/${id}`);
    } catch (err) {
      setKeys((k) => k.map((kk) => (kk.id === id ? { ...kk, revoked: false } : kk)));
      toast.error("Revoke failed");
    }
    setConfirmId(null);
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Account"
        title={loading ? "" : "API & keys"}
        description={loading ? "" : "Keys for the deploy API are charged ₦200 flat under STARTER+, counted once, forever."}
        actions={
          <PrimaryButton onClick={() => setShowGenerate(true)} disabled={loading}>
            <Plus size={14} weight="bold" /> Generate key
          </PrimaryButton>
        }
      />

      {loading ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-9 w-48" />
            <Skeleton className="h-9 w-32" />
          </div>
          <GridSkeleton items={8} cols={{ base: 1, sm: 2, lg: 3 }} />
          <CardSkeleton lines={8} />
        </>
      ) : (
        <>
<DashCard padding={false} className="overflow-hidden">
            {secret && (
              <div className="border-b border-border-faint bg-surface px-4 py-5">
                <p className="text-base font-medium text-white">Copy this now.</p>
                <p className="mt-1 text-sm text-text-muted">
                  The full secret shows once — we do not store it. If you lose it, generate a fresh key.
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <code className="flex-1 break-all rounded-sm border border-border-faint bg-bg px-3 py-2 font-mono text-xs text-white">
                    {secret}
                  </code>
                  <SecondaryButton
                    onClick={() => {
                      navigator.clipboard?.writeText(secret);
                      toast.success("Secret copied");
                    }}
                    aria-label="Copy secret"
                    className="h-9 shrink-0"
                  >
                    <Copy size={14} aria-hidden /> Copy
                  </SecondaryButton>
                </div>
              </div>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {keys.map((k) => (
                <div key={k.id} className={cn("elev-1", k.revoked && "opacity-40")}>
                  <DashCard className="p-4">
                    <div className="flex flex-col sm:flex-row items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 text-sm font-medium text-white">
                          <Key size={14} aria-hidden className="text-text-muted" />
                          {k.name}
                        </p>
                        {k.revoked && <p className="mt-0.5 text-xs text-danger">Revoked</p>}
                        <p className="mt-1 font-mono text-xs text-text-muted">{k.prefix}</p>
                        <p className="mt-1 text-xs text-text-muted">
                          Created {new Date(k.createdAt).toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" })}
                        </p>
                        <p className="mt-1 text-xs text-text-muted">
                          Last used {k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleDateString("en-NG", { month: "short", day: "numeric" }) : "—"}
                        </p>
                      </div>
                      {!k.revoked && (
                        <button
                          type="button"
                          onClick={() => setConfirmId(k.id)}
                          className="press rounded-sm border border-border-faint px-3 py-1.5 text-xs text-text-muted transition-colors hover:border-danger hover:text-danger"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  </DashCard>
                </div>
              ))}
            </div>
          </DashCard>

      <AlertDialog
        open={showGenerate}
        onOpenChange={(next) => {
          if (!next) setShowGenerate(false);
        }}
      >
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Generate API key</AlertDialogTitle>
            <AlertDialogDescription>
              Keys for the deploy API are charged ₦200 flat under STARTER+, counted once, forever.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <label className="mt-4 block">
            <span className="mb-1 block text-sm font-medium text-white">Key name</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="deploy-script"
              autoFocus
              className="w-full rounded-sm border border-border bg-bg px-3 py-2 font-mono text-sm text-white focus:border-border-hover focus:outline-none"
            />
          </label>
          <p className="mt-4 rounded-sm border border-border-faint bg-surface px-3 py-2 text-xs text-text-muted">
            Scope is <span className="font-mono text-white">&quot;maintain&quot;</span> for now — full deploy/start/stop/rebuild/delete reach, same as the console. Fine-grained scopes arrive with the API.
          </p>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setShowGenerate(false)}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void generate()}>Generate</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <DashCard padding={false}>
        <div className="border-b border-border-faint px-4 py-3.5">
          <h2 className="text-sm font-medium text-white">Costs by plan</h2>
        </div>
        <ul className="divide-y divide-border-faint">
          {plans.map((p) => (
            <li key={p.id} className="flex items-center justify-between px-4 py-3">
              <span className="font-mono text-xs text-text-secondary">{p.name}</span>
              <span className="font-mono text-sm text-white">
                <PriceTag amount={p.priceNgn ? 200 : 0} />
              </span>
            </li>
          ))}
        </ul>
      </DashCard>
        </>
      )}

      <ConfirmDialog
        open={confirmId !== null}
        title="Revoke this key?"
        body="Anything using the key — deploys, scripts, Terraform — will stop working immediately. You can generate a replacement anytime."
        confirmLabel="Revoke key"
        onClose={() => setConfirmId(null)}
        onConfirm={() => {
          if (!confirmId) return;
          revoke(confirmId);
        }}
      />
    </div>
  );
}
