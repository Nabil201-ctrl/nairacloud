"use client";

import { useState } from "react";
import { toast } from "sonner";
import { PageHead, Pill, inputCls, btnPrimary } from "@/components/ui";
import { useSettings, updateSettings } from "@/lib/mock";

export default function SettingsPage() {
  const settings = useSettings();
  const [maintenanceMsg, setMaintenanceMsg] = useState(settings.maintenanceMessage);
  const [reserve, setReserve] = useState(settings.capacityReservePct);

  const save = (patch: Parameters<typeof updateSettings>[0], msg: string) => {
    updateSettings(patch);
    toast.success(msg, { description: "Applied globally and written to the audit log." });
  };

  return (
    <div className="space-y-6">
      <PageHead title="Settings" sub="Global switches that shape what customers see and where provisioning stops." />

      <section aria-label="Maintenance mode" className="rounded-xl border border-border bg-[linear-gradient(145deg,var(--surface)_0%,var(--bg)_100%)] p-6 shadow-sm transition-all hover:border-border-hover">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/40 pb-5 mb-5">
          <div>
            <h2 className="font-bold text-text text-lg">Maintenance Mode Banner</h2>
            <p className="mt-1 max-w-prose text-sm text-text-muted">Shows a banner on the marketing site and blocks new instance deploys. Good for the two-node Twitter-style windows.</p>
          </div>
          <div className="flex items-center gap-4">
            {settings.maintenanceBanner && <Pill tone="warn">LIVE ON WEB</Pill>}
            <button
              type="button"
              role="switch"
              aria-checked={settings.maintenanceBanner}
              onClick={() => save({ maintenanceBanner: !settings.maintenanceBanner }, `Maintenance banner ${settings.maintenanceBanner ? "off" : "on"}`)}
              className={`press relative h-6 w-11 rounded-full transition-colors shadow-inner ${settings.maintenanceBanner ? "bg-accent" : "bg-border/60"}`}
            >
              <span aria-hidden className={`absolute top-0.5 h-5 w-5 rounded-full bg-bg shadow-sm transition-transform ${settings.maintenanceBanner ? "translate-x-[22px]" : "translate-x-0.5"}`} />
            </button>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
          <input value={maintenanceMsg} onChange={(e) => setMaintenanceMsg(e.target.value)} placeholder="Scheduled maintenance 2026-09-14 03:00–04:00 WAT" className={inputCls} />
          <button type="button" onClick={() => save({ maintenanceMessage: maintenanceMsg }, "Maintenance message saved")} className="press rounded-md border border-border/60 bg-surface/30 px-5 py-2 text-sm font-semibold hover:border-border-hover hover:bg-surface transition-colors">Save message</button>
        </div>
      </section>

      <section aria-label="Free tier" className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-[linear-gradient(145deg,var(--surface)_0%,var(--bg)_100%)] p-6 shadow-sm transition-all hover:border-border-hover">
        <div>
          <h2 className="font-bold text-text text-lg">Free Tier Signup</h2>
          <p className="mt-1 max-w-prose text-sm text-text-muted">FREE plan availability for new customers. Off = signup still works, but only paid plans are offered; free customers keep existing instances.</p>
        </div>
        <div className="flex items-center gap-4">
          {!settings.freeTierSignup && <Pill tone="warn">OFF</Pill>}
          <button
            type="button"
            role="switch"
            aria-checked={settings.freeTierSignup}
            onClick={() => save({ freeTierSignup: !settings.freeTierSignup }, `Free tier signup ${settings.freeTierSignup ? "disabled" : "enabled"}`)}
            className={`press relative h-6 w-11 rounded-full transition-colors shadow-inner ${settings.freeTierSignup ? "bg-accent" : "bg-border/60"}`}
          >
            <span aria-hidden className={`absolute top-0.5 h-5 w-5 rounded-full bg-bg shadow-sm transition-transform ${settings.freeTierSignup ? "translate-x-[22px]" : "translate-x-0.5"}`} />
          </button>
        </div>
      </section>

      <section aria-label="Capacity reserve" className="rounded-xl border border-border bg-[linear-gradient(145deg,var(--surface)_0%,var(--bg)_100%)] p-6 shadow-sm transition-all hover:border-border-hover">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/40 pb-5 mb-5">
          <h2 className="font-bold text-text text-lg">Capacity Reserve</h2>
          <p className="font-mono text-lg font-bold text-text tabular-nums bg-surface-hover px-3 py-1 rounded-md">{reserve}%</p>
        </div>
        <p className="mt-1 max-w-prose text-sm text-text-muted mb-6">Provisioning stops once allocated + reserve hits the node ceiling. This is the knob that turned PRO into LIMITED.</p>
        <input type="range" min={5} max={40} step={5} value={reserve} onChange={(e) => setReserve(Number(e.target.value))} className="w-full h-2 bg-border/50 rounded-full appearance-none cursor-pointer accent-accent" aria-label="Capacity reserve percent" />
        <div className="mt-8 flex flex-wrap items-center gap-4 border-t border-border/40 pt-5">
          <button type="button" onClick={() => save({ capacityReservePct: reserve }, `Capacity reserve set to ${reserve}%`)} className={btnPrimary}>Save reserve</button>
          <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-text-muted">CURRENT USAGE {Math.round(reserve / 2)}%–{reserve * 2}% HEADROOM DEPENDING ON TENANT MIX.</p>
        </div>
      </section>
    </div>
  );
}