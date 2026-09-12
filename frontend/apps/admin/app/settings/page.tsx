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

      <section aria-label="Maintenance mode" className="rounded-md border border-border bg-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Maintenance mode banner</h2>
            <p className="mt-1 max-w-prose text-sm text-text-muted">Shows a banner on the marketing site and blocks new instance deploys. Good for the two-node Twitter-style windows.</p>
          </div>
          <div className="flex items-center gap-3">
            {settings.maintenanceBanner && <Pill tone="warn">LIVE on web</Pill>}
            <button
              type="button"
              role="switch"
              aria-checked={settings.maintenanceBanner}
              onClick={() => save({ maintenanceBanner: !settings.maintenanceBanner }, `Maintenance banner ${settings.maintenanceBanner ? "off" : "on"}`)}
              className={`press relative h-6 w-11 rounded-full transition-colors ${settings.maintenanceBanner ? "bg-accent" : "bg-border"}`}
            >
              <span aria-hidden className={`absolute top-0.5 h-5 w-5 rounded-full bg-bg transition-transform ${settings.maintenanceBanner ? "translate-x-[22px]" : "translate-x-0.5"}`} />
            </button>
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
          <input value={maintenanceMsg} onChange={(e) => setMaintenanceMsg(e.target.value)} placeholder="Scheduled maintenance 2026-09-14 03:00–04:00 WAT" className={inputCls} />
          <button type="button" onClick={() => save({ maintenanceMessage: maintenanceMsg }, "Maintenance message saved")} className="press rounded-sm border border-border px-4 py-2 text-sm hover:border-border-hover">Save message</button>
        </div>
      </section>

      <section aria-label="Free tier" className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-surface p-6">
        <div>
          <h2 className="font-semibold">Free tier signup</h2>
          <p className="mt-1 max-w-prose text-sm text-text-muted">FREE plan availability for new customers. Off = signup still works, but only paid plans are offered; free customers keep existing instances.</p>
        </div>
        <div className="flex items-center gap-3">
          {!settings.freeTierSignup && <Pill tone="warn">off</Pill>}
          <button
            type="button"
            role="switch"
            aria-checked={settings.freeTierSignup}
            onClick={() => save({ freeTierSignup: !settings.freeTierSignup }, `Free tier signup ${settings.freeTierSignup ? "disabled" : "enabled"}`)}
            className={`press relative h-6 w-11 rounded-full transition-colors ${settings.freeTierSignup ? "bg-accent" : "bg-border"}`}
          >
            <span aria-hidden className={`absolute top-0.5 h-5 w-5 rounded-full bg-bg transition-transform ${settings.freeTierSignup ? "translate-x-[22px]" : "translate-x-0.5"}`} />
          </button>
        </div>
      </section>

      <section aria-label="Capacity reserve" className="rounded-md border border-border bg-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Capacity reserve</h2>
          <p className="font-mono text-sm tabular-nums">{reserve}%</p>
        </div>
        <p className="mt-1 max-w-prose text-sm text-text-muted">Provisioning stops once allocated + reserve hits the node ceiling. This is the knob that turned PRO into LIMITED.</p>
        <input type="range" min={5} max={40} step={5} value={reserve} onChange={(e) => setReserve(Number(e.target.value))} className="mt-4 w-full accent-[var(--accent)]" aria-label="Capacity reserve percent" />
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" onClick={() => save({ capacityReservePct: reserve }, `Capacity reserve set to ${reserve}%`)} className={btnPrimary}>Save reserve</button>
          <p className="self-center text-xs text-text-muted">Current usage {Math.round(reserve / 2)}%–{reserve * 2}% headroom depending on tenant mix.</p>
        </div>
      </section>
    </div>
  );
}