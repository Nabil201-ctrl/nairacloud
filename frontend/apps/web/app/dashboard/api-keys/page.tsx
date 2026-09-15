"use client";

import { useEffect, useState } from "react";
import { Plus, Copy, Key } from "@phosphor-icons/react";
import { toast } from "sonner";
import { PriceTag, cn } from "@nairacloud/ui";
import { api } from "@/lib/api";
import { ConfirmDialog } from "@/components/confirm-dialog";

type Plan = { id: string; slug: string; name: string; description: string; cpu: number; ramMb: number; storageGb: number; priceNgn: number; status: string };
type ApiKey = { id: string; name: string; prefix: string; createdAt: string; lastUsedAt: string; revoked?: boolean };

export default function ApiKeysPage() {
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [showGenerate, setShowGenerate] = useState(false);
  const [name, setName] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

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
      }
    };
    void load();
  }, []);

  const generate = async () => {
    if (!name.trim()) {
      toast.error("Name the key so you can spot it later");
      return;
    }
    try {
      const key = await api().post("/v1/api-keys", { name: name.trim() }) as ApiKey & { raw: string };
      setSecret(key.raw);
      setKeys((k) => [key, ...k]);
      setName("");
    } catch (err) {
      toast.error("Generate failed");
    }
  };

  const revoke = async (id: string) => {
    try {
      await api().del(`/v1/api-keys/${id}`);
      setKeys((k) => k.map((kk) => (kk.id === id ? { ...kk, revoked: true } : kk)));
      toast.success("Key revoked");
    } catch (err) {
      toast.error("Revoke failed");
    }
    setConfirmId(null);
  };

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">API &amp; keys</h1>
          <p className="mt-1 text-sm text-text-muted">Keys for the deploy API are charged ₦200 flat under STARTER+, counted once, forever.</p>
        </div>
        <button type="button" onClick={() => setShowGenerate(true)} className="press flex items-center gap-2 rounded-sm bg-accent px-5 py-2.5 text-sm font-semibold text-accent-fg hover:bg-accent-hover">
          <Plus size={16} aria-hidden /> Generate key
        </button>
      </div>

      <div className={cn("mt-6 overflow-hidden rounded-md border border-border bg-surface", secret && "border-accent")}>
        {secret && (
          <div className="border-b border-bearing bg-bearing/5 px-5 py-5">
            <p className="text-lg font-bold">Copy this now.</p>
            <p className="mt-1 text-sm text-text-muted">The full secret shows once — we do not store it. If you lose it, generate a fresh key.</p>
            <div className="mt-3 flex items-center gap-2">
              <code className="flex-1 break-all rounded-sm border border-border bg-bg px-3 py-2 font-mono text-xs">{secret}</code>
              <button type="button" onClick={() => { navigator.clipboard?.writeText(secret); toast.success("Secret copied"); }} aria-label="Copy secret" className="press inline-flex h-9 items-center gap-1.5 rounded-sm border border-border px-3 text-sm hover:border-border-hover"><Copy size={14} aria-hidden /> Copy</button>
            </div>
          </div>
        )}
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border text-xs uppercase tracking-wider text-text-muted">
              <th className="px-5 py-3">Name</th>
              <th className="px-5 py-3">Prefix</th>
              <th className="px-5 py-3">Created</th>
              <th className="px-5 py-3">Last used</th>
              <th className="w-24 px-5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {keys.map((k) => (
              <tr key={k.id} className={cn("transition-colors hover:bg-surface-hover", k.revoked && "opacity-40")}>
                <td className="px-5 py-3">
                  <p className="flex items-center gap-2 text-sm font-medium"><Key size={14} aria-hidden className="text-text-muted" />{k.name}</p>
                  {k.revoked && <p className="mt-0.5 text-xs text-danger">Revoked</p>}
                </td>
                <td className="px-5 py-3 font-mono text-xs text-text-muted">{k.prefix}</td>
                <td className="px-5 py-3 font-mono text-xs text-text-muted">{new Date(k.createdAt).toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" })}</td>
                <td className="px-5 py-3 font-mono text-xs text-text-muted">{k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleDateString("en-NG", { month: "short", day: "numeric" }) : "—"}</td>
                <td className="px-5 py-3 text-right">
                  {!k.revoked && (
                    <button type="button" onClick={() => setConfirmId(k.id)} className="press rounded-sm border border-border px-3 py-1.5 text-xs text-text-muted hover:border-danger hover:text-danger">Revoke</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showGenerate && (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
          <button type="button" aria-label="Close" onClick={() => setShowGenerate(false)} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <div role="dialog" aria-modal="true" aria-label="Generate API key" className="relative w-full max-w-md rounded-md border border-border bg-surface p-6" style={{ boxShadow: "0 32px 80px rgba(0,0,0,0.6)" }}>
            <h2 className="text-lg font-bold">Generate API key</h2>
            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-medium">Key name</span>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="deploy-script" autoFocus className="w-full rounded-sm border border-border bg-bg px-3 py-2 font-mono text-sm focus:border-accent focus:outline-none" />
            </label>
            <p className="mt-4 rounded-sm border border-bearing/40 bg-bearing/10 px-3 py-2 text-xs text-text-muted">Scope is <span className="font-mono">"maintain"</span> for now — full deploy/start/stop/rebuild/delete reach, same as the console. Fine-grained scopes arrive with the API.</p>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setShowGenerate(false)} className="press rounded-sm border border-border px-4 py-2 text-sm hover:border-border-hover">Cancel</button>
              <button type="button" onClick={generate} className="press rounded-sm bg-accent px-5 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover">Generate</button>
            </div>
          </div>
        </div>
      )}

      <div className="mt-8 rounded-md border border-border bg-surface">
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-sm font-semibold">Costs by plan</h2>
        </div>
        <ul className="divide-y divide-border">
          {plans.map((p) => (
            <li key={p.id} className="flex items-center justify-between px-5 py-3.5">
              <span className="font-mono text-xs">{p.name}</span>
              <span className="font-mono text-sm"><PriceTag amount={p.priceNgn ? 200 : 0} /></span>
            </li>
          ))}
        </ul>
      </div>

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
    </section>
  );
}