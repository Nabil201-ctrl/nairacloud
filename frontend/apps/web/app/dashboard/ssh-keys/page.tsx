"use client";

import { useCallback, useEffect, useState } from "react";
import { EmptyState, TableSkeleton } from "@nairacloud/ui";
import { Plus, Trash, Key } from "@phosphor-icons/react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { notifyError } from "@/lib/notify-error";
import { ApiError } from "@nairacloud/api-client";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { AddSshKeyDialog } from "@/components/add-ssh-key-dialog";
import { DashCard, PageHeader, PrimaryButton } from "@/components/dashboard";
import { ErrorState } from "@/components/error-state";

type SshKey = { id: string; name: string; fingerprint: string; createdAt: string };

export default function SshKeysPage() {
  const [keys, setKeys] = useState<SshKey[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api().get("/v1/ssh-keys") as SshKey[];
      setKeys(data ?? []);
    } catch (err) {
      setError(errorMessage(err, "We couldn’t load your SSH keys. Check your connection and try again."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const addKey = async (name: string, pub: string) => {
    // Optimistic: show the key immediately; roll back on failure.
    const optimisticKey: SshKey = { id: `opt-${Date.now()}`, name, fingerprint: "pending…", createdAt: new Date().toISOString() };
    setKeys((k) => [optimisticKey, ...k]);
    setShowAdd(false);
    toast.success(`Key "${name}" added`);
    try {
      const key = await api().post("/v1/ssh-keys", { name, publicKey: pub }) as SshKey;
      setKeys((k) => k.map((kk) => (kk.id.startsWith("opt-") ? key : kk)));
    } catch (err) {
      setKeys((k) => k.filter((kk) => !kk.id.startsWith("opt-")));
      notifyError(err, "We couldn’t add that SSH key.");
    }
  };

  const removeKey = async (id: string) => {
    // Optimistic: remove immediately; roll back on failure.
    const removed = keys.find((kk) => kk.id === id);
    setKeys((k) => k.filter((kk) => kk.id !== id));
    toast.success("Key deleted");
    try {
      await api().del(`/v1/ssh-keys/${id}`);
    } catch (err) {
      if (removed) setKeys((k) => [removed, ...k]);
      notifyError(err, "We couldn’t delete that SSH key.");
    }
    setConfirmId(null);
  };

  return (
    <div className="max-w-5xl space-y-8">
      <PageHeader
        eyebrow="Account"
        title={loading ? "" : "SSH keys"}
        description={loading ? "" : "Manage the public keys used to access your instances securely."}
        actions={
          <PrimaryButton onClick={() => setShowAdd(true)} disabled={loading}>
            <Plus size={14} weight="bold" /> Generate / add key
          </PrimaryButton>
        }
      />

      {loading ? (
        <TableSkeleton rows={6} columns={4} />
      ) : error ? (
        <ErrorState
          title="Couldn’t load your SSH keys"
          message={error}
          onRetry={() => void load()}
          className="max-w-2xl"
        />
      ) : keys.length === 0 ? (
        <EmptyState
          title="No SSH keys"
          body="Auto-generate a key in your browser, or paste an existing public key."
          icon={<Key size={32} />}
          action={
            <PrimaryButton onClick={() => setShowAdd(true)}>
              Generate or add a key
            </PrimaryButton>
          }
        />
      ) : (
        <DashCard padding={false} className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-border-faint text-xs font-medium text-text-muted">
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Fingerprint</th>
                <th className="px-4 py-3">Added</th>
                <th className="w-16 px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-faint">
              {keys.map((k) => (
                <tr key={k.id} className="group transition-colors hover:bg-surface-hover/50">
                  <td className="max-w-[12rem] truncate px-4 py-3.5 font-medium text-text" title={k.name}>{k.name}</td>
                  <td className="max-w-[20rem] truncate px-4 py-3.5 font-mono text-xs text-text-muted" title={k.fingerprint}>{k.fingerprint}</td>
                  <td className="px-4 py-3.5 text-text-muted">
                    {new Date(k.createdAt).toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" })}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setConfirmId(k.id)}
                        aria-label={`Delete ${k.name}`}
                        className="press inline-flex h-8 w-8 items-center justify-center rounded-sm text-text-muted transition-colors hover:bg-danger/10 hover:text-danger"
                      >
                        <Trash size={16} aria-hidden />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </DashCard>
      )}
      <p className="text-sm text-text-muted">New instances automatically inject your SSH keys during bootstrap.</p>

      <AddSshKeyDialog
        open={showAdd}
        onClose={() => setShowAdd(false)}
        onSave={addKey}
      />

      <ConfirmDialog
        open={confirmId !== null}
        title="Delete SSH key?"
        body="Instances currently using this key will not be affected, but you won't be able to use it for new instances. Are you sure you want to remove it?"
        confirmLabel="Delete key"
        onClose={() => setConfirmId(null)}
        onConfirm={() => {
          if (!confirmId) return;
          void removeKey(confirmId);
        }}
      />
    </div>
  );
}
