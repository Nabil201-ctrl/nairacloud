"use client";

import { useCallback, useEffect, useState } from "react";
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
  EmptyState,
  TableSkeleton,
  cn,
} from "@nairacloud/ui";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { notifyError } from "@/lib/notify-error";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DashCard, PageHeader, PrimaryButton, SecondaryButton } from "@/components/dashboard";
import { ErrorState } from "@/components/error-state";

type ApiKey = { id: string; name: string; prefix: string; createdAt: string; lastUsedAt: string; revoked?: boolean };

export default function ApiKeysPage() {
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [showGenerate, setShowGenerate] = useState(false);
  const [name, setName] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const k = await api().get("/v1/api-keys") as ApiKey[];
      setKeys(k ?? []);
    } catch (err) {
      setError(errorMessage(err, "We couldn’t load your API keys. Check your connection and try again."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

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
      notifyError(err, "We couldn’t generate that API key.");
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
      notifyError(err, "We couldn’t revoke that API key.");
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
        <TableSkeleton rows={5} columns={5} />
      ) : error ? (
        <ErrorState
          title="Couldn’t load your API keys"
          message={error}
          onRetry={() => void load()}
          className="max-w-2xl"
        />
      ) : (
        <>
          {secret ? (
            <DashCard className="border-accent/30">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-text">Copy this key now</p>
                  <p className="mt-1 text-sm text-text-muted">
                    The full secret shows once. We do not store it, so generate a new key if you lose it.
                  </p>
                </div>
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
              <code className="mt-3 block break-all rounded-sm border border-border-faint bg-bg px-3 py-2 font-mono text-xs text-text">
                {secret}
              </code>
            </DashCard>
          ) : null}

          {keys.length === 0 ? (
            <EmptyState
              title="No API keys"
              body="Generate a key to run deploys, scripts, or automation against the NairaCloud API."
              icon={<Key size={32} />}
              action={<PrimaryButton onClick={() => setShowGenerate(true)}>Generate key</PrimaryButton>}
            />
          ) : (
            <DashCard padding={false} className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border-faint text-xs font-medium text-text-muted">
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Key</th>
                    <th className="px-4 py-3">Created</th>
                    <th className="px-4 py-3">Last used</th>
                    <th className="w-24 px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-faint">
                  {keys.map((k) => (
                    <tr key={k.id} className={cn("transition-colors hover:bg-surface-hover/50", k.revoked && "opacity-50")}>
                      <td className="max-w-[14rem] truncate px-4 py-3.5 font-medium text-text" title={k.name}>
                        <span className="flex items-center gap-2">
                          <Key size={14} aria-hidden className="shrink-0 text-text-muted" />
                          <span className="truncate">{k.name}</span>
                          {k.revoked ? <span className="shrink-0 text-xs font-normal text-danger">Revoked</span> : null}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-text-muted">{k.prefix}</td>
                      <td className="px-4 py-3.5 text-text-muted">
                        {new Date(k.createdAt).toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" })}
                      </td>
                      <td className="px-4 py-3.5 text-text-muted">
                        {k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" }) : "Never"}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        {!k.revoked ? (
                          <button
                            type="button"
                            onClick={() => setConfirmId(k.id)}
                            className="press text-xs font-medium text-text-muted transition-colors hover:text-danger"
                          >
                            Revoke
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </DashCard>
          )}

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
            <span className="mb-1 block text-sm font-medium text-text">Key name</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="deploy-script"
              autoFocus
              className="w-full rounded-sm border border-border bg-bg px-3 py-2 font-mono text-sm text-text focus:border-border-hover focus:outline-none"
            />
          </label>
          <p className="mt-4 rounded-sm border border-border-faint bg-surface px-3 py-2 text-xs text-text-muted">
            Scope is <span className="font-mono text-text">&quot;maintain&quot;</span> for now — full deploy/start/stop/rebuild/delete reach, same as the console. Fine-grained scopes arrive with the API.
          </p>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setShowGenerate(false)}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void generate()}>Generate</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

          <p className="text-xs text-text-muted">
            Keys cost ₦200 once under Starter and above. No monthly charge.
          </p>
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
