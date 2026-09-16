"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PageHead, Pill, inputCls, btnPrimary } from "@/components/ui";
import { api } from "@/lib/api";

type Settings = Record<string, unknown>;

export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings>({});

  useEffect(() => {
    const load = async () => {
      try {
        const data = await api().get("/v1/admin/settings") as Settings;
        setSettings(data ?? {});
      } catch (err) {
        console.error("Failed to load settings", err);
      }
    };
    void load();
  }, []);

  const maintenanceBanner = (settings.maintenanceBanner as boolean) ?? false;
  const maintenanceMessage = (settings.maintenanceMessage as string) ?? "";
  const freeTierSignup = (settings.freeTierSignup as boolean) ?? true;
  const capacityReservePct = (settings.capacityReservePct as number) ?? 10;

  const [maintenanceMsg, setMaintenanceMsg] = useState(maintenanceMessage);
  const [reserve, setReserve] = useState(capacityReservePct);

  const save = async (patch: Record<string, unknown>, msg: string) => {
    try {
      await api().patch("/v1/admin/settings", patch);
      setSettings((s) => ({ ...s, ...patch }));
      toast.success(msg, { description: "Applied globally and written to the audit log." });
    } catch (err) {
      toast.error("Save failed");
    }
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
            {maintenanceBanner && <Pill tone="warn">LIVE ON WEB</Pill>}
            <button
              type="button"
              role="switch"
              aria-checked={maintenanceBanner}
              onClick={() => {
                void save(
                  { maintenanceBanner: !maintenanceBanner },
                  maintenanceBanner ? "Maintenance banner off" : "Maintenance banner on",
                );
              }}
              className={`press relative h-6 w-11 rounded-full transition-colors shadow-inner ${maintenanceBanner ? "bg-accent" : "bg-border/60"}`}
            >
              <span aria-hidden className={`absolute top-0.5 h-5 w-5 rounded-full bg-bg shadow-sm transition-transform ${maintenanceBanner ? "translate-x-[22px]" : "translate-x-0.5"}`} />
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
          {!freeTierSignup && <Pill tone="warn">OFF</Pill>}
          <button
            type="button"
            role="switch"
            aria-checked={freeTierSignup}
            onClick={() => {
              void save(
                { freeTierSignup: !freeTierSignup },
                freeTierSignup ? "Free tier signup disabled" : "Free tier signup enabled",
              );
            }}
            className={`press relative h-6 w-11 rounded-full transition-colors shadow-inner ${freeTierSignup ? "bg-accent" : "bg-border/60"}`}
          >
            <span aria-hidden className={`absolute top-0.5 h-5 w-5 rounded-full bg-bg shadow-sm transition-transform ${freeTierSignup ? "translate-x-[22px]" : "translate-x-0.5"}`} />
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