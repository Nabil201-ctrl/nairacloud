"use client";

import { useEffect, useState } from "react";
import { EmptyState } from "@nairacloud/ui";
import { Plus, Trash, Key } from "@phosphor-icons/react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { AddSshKeyDialog } from "@/components/add-ssh-key-dialog";

type SshKey = { id: string; name: string; fingerprint: string; addedAt: string };

export default function SshKeysPage() {
  const [keys, setKeys] = useState<SshKey[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const data = await api().get("/v1/ssh-keys") as SshKey[];
        setKeys(data ?? []);
      } catch (err) {
        console.error("Failed to load ssh keys", err);
      }
    };
    void load();
  }, []);

  const addKey = async (name: string, pub: string) => {
    try {
      const key = await api().post("/v1/ssh-keys", { name, publicKey: pub }) as SshKey;
      setKeys((k) => [key, ...k]);
      setShowAdd(false);
      toast.success(`Key "${name}" added`);
    } catch (err) {
      toast.error("Key add failed");
    }
  };

  const removeKey = async (id: string) => {
    try {
      await api().del(`/v1/ssh-keys/${id}`);
      setKeys((k) => k.filter((kk) => kk.id !== id));
      toast.success("Key deleted");
    } catch (err) {
      toast.error("Delete failed");
    }
    setConfirmId(null);
  };

  return (
    <div className="max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-8">
        <div>
          <h1 className="text-xl font-medium tracking-tight text-text">SSH Keys</h1>
          <p className="mt-1 text-sm text-text-muted">Manage the public keys used to access your instances securely.</p>
        </div>
        <button type="button" onClick={() => setShowAdd(true)} className="press flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-bold text-accent-fg hover:bg-accent-hover transition-colors">
          <Plus size={16} weight="bold" /> Add SSH key
        </button>
      </div>

      <div className="overflow-x-auto rounded-md border border-border/60 bg-surface/30">
        {keys.length === 0 ? (
          <div className="p-12">
            <EmptyState
              title="No SSH keys"
              body="Add your public key to authenticate into instances without a password."
              icon={<Key size={32} />}
              action={<button type="button" onClick={() => setShowAdd(true)} className="press mt-4 inline-block rounded-md bg-accent px-5 py-2.5 text-sm font-bold text-accent-fg hover:bg-accent-hover transition-colors">Add your first key</button>}
            />
          </div>
        ) : (
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-border/60 bg-surface-hover/20 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                <th className="px-5 py-3">Name</th>
                <th className="px-5 py-3">Fingerprint</th>
                <th className="px-5 py-3">Added</th>
                <th className="w-16 px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {keys.map((k) => (
                <tr key={k.id} className="transition-colors hover:bg-surface-hover/40 group">
                  <td className="px-5 py-3.5 font-medium text-text">{k.name}</td>
                  <td className="px-5 py-3.5 font-mono text-xs text-text-muted">{k.fingerprint}</td>
                  <td className="px-5 py-3.5 text-text-muted">{new Date(k.addedAt).toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" })}</td>
                  <td className="px-5 py-3.5">
                    <div className="flex justify-end opacity-0 group-hover:opacity-100 transition-opacity">
                      <button type="button" onClick={() => setConfirmId(k.id)} aria-label={`Delete ${k.name}`} className="press inline-flex h-8 w-8 items-center justify-center rounded-md text-text-muted hover:bg-danger/10 hover:text-danger transition-colors">
                        <Trash size={16} aria-hidden />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="mt-4 text-[13px] text-text-muted">New instances automatically inject your SSH keys during bootstrap.</p>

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
          const k = keys.find((kk) => kk.id === confirmId);
          removeMockSshKey(confirmId);
          toast.success(`Key "${k?.name ?? confirmId}" deleted`);
          setConfirmId(null);
        }}
      />
    </div>
  );
}