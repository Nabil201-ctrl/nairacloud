"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";

export function AddSshKeyDialog({ open, onClose, onSave }: { open: boolean; onClose: () => void; onSave: (name: string, publicKey: string) => void }) {
  const [name, setName] = useState("");
  const [pub, setPub] = useState("");

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const save = () => {
    if (!name.trim()) {
      toast.error("Give the key a name");
      return;
    }
    if (!pub.trim().startsWith("ssh-")) {
      toast.error("Paste a valid public key — it starts with ssh-ed25519, ssh-rsa, ecdsa-sha2-…");
      return;
    }
    onSave(name.trim(), pub.trim());
    setName("");
    setPub("");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center" role="presentation">
      <button type="button" aria-label="Close dialog" onClick={onClose} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div role="dialog" aria-modal="true" aria-label="Add SSH key" className="relative w-full max-w-lg rounded-md border border-border bg-surface p-6" style={{ boxShadow: "0 32px 80px rgba(0,0,0,0.6)" }}>
        <h2 className="text-lg font-bold">Add SSH key</h2>
        <p className="mt-1 text-xs text-text-muted">Paste the public side (id_ed25519.pub / id_rsa.pub) — never your private key.</p>
        <label className="mt-4 block">
          <span className="mb-1 block text-sm font-medium">Key name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="my-laptop" className="w-full rounded-sm border border-border bg-bg px-3 py-2 font-mono text-sm focus:border-accent focus:outline-none" />
        </label>
        <label className="mt-4 block">
          <span className="mb-1 block text-sm font-medium">Public key</span>
          <textarea value={pub} onChange={(e) => setPub(e.target.value)} rows={4} placeholder="ssh-ed25519 AAAA…" className="w-full rounded-sm border border-border bg-bg px-3 py-2 font-mono text-xs focus:border-accent focus:outline-none" />
        </label>
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="press rounded-sm border border-border px-4 py-2 text-sm hover:border-border-hover">Cancel</button>
          <button type="button" onClick={save} className="press rounded-sm bg-accent px-5 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover">Save key</button>
        </div>
      </div>
    </div>
  );
}