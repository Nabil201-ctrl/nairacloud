"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, DownloadSimple, Sparkle, WarningCircle } from "@phosphor-icons/react";
import { downloadTextFile, generateEd25519SshKey, type GeneratedSshKey } from "@/lib/ssh-keygen";

type Mode = "paste" | "generate";

export function AddSshKeyDialog({
  open,
  onClose,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  onSave: (name: string, publicKey: string) => void | Promise<void>;
}) {
  const [mode, setMode] = useState<Mode>("generate");
  const [name, setName] = useState("");
  const [pub, setPub] = useState("");
  const [generated, setGenerated] = useState<GeneratedSshKey | null>(null);
  const [downloaded, setDownloaded] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      setMode("generate");
      setName("");
      setPub("");
      setGenerated(null);
      setDownloaded(false);
      setBusy(false);
    }
  }, [open]);

  if (!open) return null;

  const resetGenerated = () => {
    setGenerated(null);
    setDownloaded(false);
  };

  const onGenerate = async () => {
    const keyName = name.trim() || "nairacloud";
    setBusy(true);
    try {
      const key = await generateEd25519SshKey(keyName);
      setName(key.name);
      setGenerated(key);
      setDownloaded(false);
      downloadTextFile(key.filename, key.privateKey);
      setDownloaded(true);
      toast.success("Private key downloaded", {
        description: "Save it somewhere safe — we never store it.",
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not generate key");
    } finally {
      setBusy(false);
    }
  };

  const copyPrivate = async () => {
    if (!generated) return;
    try {
      await navigator.clipboard.writeText(generated.privateKey);
      toast.success("Private key copied");
    } catch {
      toast.error("Copy failed");
    }
  };

  const redownload = () => {
    if (!generated) return;
    downloadTextFile(generated.filename, generated.privateKey);
    setDownloaded(true);
    toast.success("Private key downloaded again");
  };

  const save = async () => {
    if (mode === "generate") {
      if (!generated) {
        toast.error("Generate a key first");
        return;
      }
      if (!downloaded) {
        toast.error("Download your private key before saving");
        return;
      }
      setBusy(true);
      try {
        await onSave(generated.name, generated.publicKey);
        setName("");
        setPub("");
        resetGenerated();
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!name.trim()) {
      toast.error("Give the key a name");
      return;
    }
    if (!pub.trim().startsWith("ssh-")) {
      toast.error("Paste a valid public key — it starts with ssh-ed25519, ssh-rsa, ecdsa-sha2-…");
      return;
    }
    setBusy(true);
    try {
      await onSave(name.trim(), pub.trim());
      setName("");
      setPub("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center" role="presentation">
      <button type="button" aria-label="Close dialog" onClick={onClose} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Add SSH key"
        className="relative w-full max-w-lg rounded-md border border-border bg-surface p-6"
        style={{ boxShadow: "0 32px 80px rgba(0,0,0,0.6)" }}
      >
        <h2 className="text-lg font-bold">Add SSH key</h2>
        <p className="mt-1 text-xs text-text-muted">
          Generate a key in your browser, or paste an existing public key. We only store the public half.
        </p>

        <div className="mt-4 flex rounded-md border border-border bg-bg p-1" role="tablist" aria-label="SSH key source">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "generate"}
            onClick={() => {
              setMode("generate");
              setPub("");
            }}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-sm px-3 py-2 text-sm font-medium transition-colors ${
              mode === "generate" ? "bg-accent text-accent-fg" : "text-text-muted hover:text-text"
            }`}
          >
            <Sparkle size={14} weight="bold" /> Auto-generate
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "paste"}
            onClick={() => {
              setMode("paste");
              resetGenerated();
            }}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-sm px-3 py-2 text-sm font-medium transition-colors ${
              mode === "paste" ? "bg-accent text-accent-fg" : "text-text-muted hover:text-text"
            }`}
          >
            Paste existing
          </button>
        </div>

        <label className="mt-4 block">
          <span className="mb-1 block text-sm font-medium">Key name</span>
          <input
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (mode === "generate" && generated) resetGenerated();
            }}
            placeholder={mode === "generate" ? "nairacloud-laptop" : "my-laptop"}
            className="w-full rounded-sm border border-border bg-bg px-3 py-2 font-mono text-sm focus:border-accent focus:outline-none"
          />
        </label>

        {mode === "paste" ? (
          <label className="mt-4 block">
            <span className="mb-1 block text-sm font-medium">Public key</span>
            <textarea
              value={pub}
              onChange={(e) => setPub(e.target.value)}
              rows={4}
              placeholder="ssh-ed25519 AAAA… you@laptop"
              className="w-full rounded-sm border border-border bg-bg px-3 py-2 font-mono text-xs focus:border-accent focus:outline-none"
            />
          </label>
        ) : (
          <div className="mt-4 space-y-3">
            {!generated ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void onGenerate()}
                className="press flex w-full items-center justify-center gap-2 rounded-sm border border-dashed border-border bg-bg px-4 py-3 text-sm font-semibold hover:border-accent hover:text-accent disabled:opacity-50"
              >
                <Sparkle size={16} weight="bold" />
                {busy ? "Generating…" : "Generate ed25519 keypair"}
              </button>
            ) : (
              <>
                <div className="rounded-sm border border-warning/40 bg-warning/10 px-3 py-3 text-xs text-text">
                  <div className="flex items-start gap-2">
                    <WarningCircle size={16} className="mt-0.5 shrink-0 text-warning" weight="fill" />
                    <div>
                      <p className="font-semibold text-warning">Download your private key now</p>
                      <p className="mt-1 text-text-muted">
                        We never store it. Without this file you will not be able to SSH into new instances.
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={redownload}
                      className="press inline-flex items-center gap-1.5 rounded-sm border border-border bg-surface px-3 py-1.5 text-xs font-semibold hover:border-border-hover"
                    >
                      <DownloadSimple size={14} /> Download {generated.filename}
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyPrivate()}
                      className="press inline-flex items-center gap-1.5 rounded-sm border border-border bg-surface px-3 py-1.5 text-xs font-semibold hover:border-border-hover"
                    >
                      <Copy size={14} /> Copy private key
                    </button>
                  </div>
                </div>
                <div className="rounded-sm border border-border bg-bg px-3 py-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">Fingerprint</p>
                  <p className="mt-1 break-all font-mono text-xs text-text">{generated.fingerprint}</p>
                </div>
                <label className="flex cursor-pointer items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={downloaded}
                    onChange={(e) => setDownloaded(e.target.checked)}
                    className="mt-1 h-4 w-4 accent-accent"
                  />
                  <span>I saved the private key file and understand NairaCloud only keeps the public key.</span>
                </label>
                <button
                  type="button"
                  onClick={resetGenerated}
                  className="text-xs text-text-muted hover:text-text"
                >
                  Generate a different key
                </button>
              </>
            )}
          </div>
        )}

        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="press rounded-sm border border-border px-4 py-2 text-sm hover:border-border-hover">
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || (mode === "generate" && (!generated || !downloaded))}
            onClick={() => void save()}
            className="press rounded-sm bg-accent px-5 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            Save key
          </button>
        </div>
      </div>
    </div>
  );
}
