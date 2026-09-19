"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Modal } from "@/components/modal";
import { api } from "@/lib/api";

type ProbeStep = { cmd: string; out: string; code: number };

type ProbeResult = {
  ip: string;
  cpu: number;
  ramMb: number;
  storageGb: number;
  os?: string;
  arch?: string;
  dockerInstalled: boolean;
  containers: { id: string; name: string; image: string; status: string }[];
  useCase?: string;
  plans?: { label: string; slices: { cpu: number; ramMb: number; storageGb: number }[] }[];
  transcript: ProbeStep[];
};

type SellPlan = {
  mode: "one" | "split";
  slices: number;
  label: string;
};

export function OnboardModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const [ip, setIp] = useState("");
  const [port, setPort] = useState(22);
  const [user, setUser] = useState("root");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [probe, setProbe] = useState<ProbeResult | null>(null);
  const [plan, setPlan] = useState<number | null>(null);
  const [showLog, setShowLog] = useState(false);

  const field = "w-full rounded-sm border border-border bg-surface px-3 py-2 text-sm font-mono focus:border-accent focus:outline-none";

  const doProbe = async () => {
    if (!ip || !user) return toast.error("IP and SSH user are required");
    setBusy(true);
    try {
      const r = (await api().post("/v1/admin/nodes/probe", {
        ip,
        sshPort: port,
        sshUser: user,
        sshPassword: password || undefined,
      })) as ProbeResult;
      setProbe(r);
      setPlan(r.useCase ? 0 : null);
      toast.success(`Probed ${r.ip} — ${r.cpu}vCPU / ${r.ramMb}MB / ${r.storageGb}GB`);
    } catch (e) {
      toast.error("Probe failed — check IP/password");
    }
    setBusy(false);
  };

  const toSeed = (slice: { cpu: number; ramMb: number; storageGb: number }): { cpu: number; ramMb: number; storageGb: number } =>
    ({ cpu: Math.max(0, Math.floor(slice.cpu)), ramMb: Math.max(0, Math.floor(slice.ramMb)), storageGb: Math.max(0, Math.floor(slice.storageGb)) });

  const onboard = async () => {
    if (!probe) return;
    if (plan == null) return toast.error("Pick how to sell this box");
    const slices = probe.plans?.[plan]?.slices;
    const sellPlan: SellPlan = slices && slices.length > 0
      ? { mode: "split", slices: slices.length, label: probe.plans![plan]!.label }
      : { mode: "one", slices: 1, label: probe.plans![plan]?.label ?? "Whole box" };
    setBusy(true);
    try {
      await api().post("/v1/admin/nodes/onboard", {
        name: name || `box-${ip.replace(/[^a-zA-Z0-9]/g, "-")}`,
        provider: "manual",
        region: "probed",
        ip,
        sshPort: port,
        sshUser: user,
        sshPassword: password || undefined,
        sellPlan,
        commandLog: probe.transcript,
        reservedCpu:  plan != null && (probe.plans?.[plan]?.slices?.length ?? 1) > 1 ? 0 : undefined,
      });
      toast.success("Node onboarded — agent installing in background");
      setIp(""); setPassword(""); setName(""); setProbe(null); setPlan(null);
      onClose();
      onDone();
    } catch {
      toast.error("Onboard failed");
    }
    setBusy(false);
  };

  return (
    <Modal
      open={open}
      title="Add node"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className="press rounded-sm border border-border px-4 py-2 text-sm hover:border-border-hover">Cancel</button>
          <button type="button" onClick={onboard} disabled={busy || !probe} className="press rounded-sm bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover">Onboard</button>
        </>
      }
    >
      <div className="space-y-3">
        <input placeholder="Node name (optional)" value={name} onChange={(e) => setName(e.target.value)} className={field} />
        <div className="grid grid-cols-2 gap-3">
          <input placeholder="IP or hostname · e.g. 192.0.2.10" value={ip} onChange={(e) => setIp(e.target.value)} className={field} />
          <div className="grid grid-cols-2 gap-2">
            <input type="number" value={port} onChange={(e) => setPort(Number(e.target.value) || 22)} className={field} placeholder="Port" />
          </div>
          <input placeholder="SSH user · root" value={user} onChange={(e) => setUser(e.target.value)} className={field} />
          <input type="password" placeholder="SSH password (or leave blank for key)" value={password} onChange={(e) => setPassword(e.target.value)} className={field} />
        </div>
        <button type="button" onClick={doProbe} disabled={busy} className="press rounded-sm border border-border px-3 py-1.5 text-xs font-semibold uppercase tracking-wider hover:bg-surface hover:text-info transition-colors">
          {busy ? "Probing…" : "Probe box (detect specs)"}
        </button>
      </div>

      {probe && (
        <div className="mt-4 space-y-3">
          <p className="font-mono text-xs text-text-muted">
            {probe.cpu}vCPU · {probe.ramMb}MB · {probe.storageGb}GB · {probe.os ?? ""} {probe.arch ?? ""}
          </p>
          <p className="text-sm text-text-muted">
            Docker {probe.dockerInstalled ? "installed" : "not detected"}
            {probe.containers.length > 0 ? ` · ${probe.containers.length} live container(s)` : " · no containers"}
          </p>
          {probe.useCase && <p className="text-sm text-text-muted">{probe.useCase}</p>}
          {probe.containers.length > 0 && (
            <div className="rounded-sm border border-border bg-surface/30 p-3">
              <p className="mb-2 font-mono text-xs font-semibold uppercase tracking-wider text-text-muted">
                Live containers detected
              </p>
              <ul className="space-y-1 font-mono text-xs text-text">
                {probe.containers.map((c, i) => (
                  <li key={i} className="flex flex-wrap gap-2">
                    <span className="text-text-muted">#{c.id.slice(0, 8)}</span>
                    <span className="text-text">{c.name || c.image}</span>
                    <span className="text-text-muted">{c.image}</span>
                    <span className="text-text-muted">{c.status}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <button
            type="button"
            onClick={() => setShowLog((v) => !v)}
            className="press rounded-sm border border-border px-3 py-1.5 text-xs font-semibold uppercase tracking-wider hover:bg-surface hover:text-info transition-colors"
          >
            {showLog ? "Hide probe log" : "Show probe log"}
          </button>
          {showLog && (
            <pre className="max-h-64 overflow-auto rounded-sm border border-border bg-surface/30 p-3 font-mono text-xs text-text-muted">
              {probe.transcript.map((t, i) => (
                <div key={i}>
                  <span className="text-accent">$ </span>
                  <span className="text-text">{t.cmd}</span>
                  <span className={t.code === 0 ? "text-text-muted" : "text-danger"}>{t.out || "(no output)"}</span>
                  <span className="text-danger">{t.code !== 0 ? ` [exit ${t.code}]` : ""}</span>
                </div>
              ))}
            </pre>
          )}
          <div className="space-y-2">
            {(probe.plans ?? []).map((p, i) => (
              <label key={i} className={`flex cursor-pointer items-center gap-3 rounded-sm border p-3 transition-colors ${plan === i ? "border-accent bg-accent/5" : "border-border hover:border-border-hover"}`}>
                <input type="radio" name="sellplan" checked={plan === i} onChange={() => setPlan(i)} className="accent-accent" />
                <span className="flex-1">
                  <span className="block text-sm font-semibold text-text">{p.label}</span>
                  {p.slices.map((s, j) => (
                    <span key={j} className="block font-mono text-xs text-text-muted">{s.cpu}vCPU · {s.ramMb}MB · {s.storageGb}GB</span>
                  ))}
                </span>
              </label>
            ))}
          </div>
        </div>
      )}
    </Modal>
  );
}
