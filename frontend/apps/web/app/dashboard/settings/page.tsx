"use client";

import { useState } from "react";
import { toast } from "sonner";
import { cn } from "@nairacloud/ui";
import { ConfirmDialog } from "@/components/confirm-dialog";

const TABS = ["Profile", "Security", "Notifications", "Danger"] as const;
type Tab = (typeof TABS)[number];

const validPassword = (p: string) => p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p);

export default function SettingsPage() {
  const [tab, setTab] = useState<Tab>("Profile");

  return (
    <section>
      <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
      <div className="mt-6 flex gap-1 border-b border-border">
        {TABS.map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)} className={cn("press border-b-2 px-4 py-2.5 text-sm transition-colors", tab === t ? "border-accent text-text" : "border-transparent text-text-muted hover:text-text")}>
            {t}
          </button>
        ))}
      </div>
      <div className="mt-6">{tab === "Profile" ? <ProfileTab /> : tab === "Security" ? <SecurityTab /> : tab === "Notifications" ? <NotificationsTab /> : <DangerTab />}</div>
    </section>
  );
}

function ProfileTab() {
  const [name, setName] = useState("Ada Naira");
  const [email, setEmail] = useState("ada.naira@example.com");
  const initials = name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="max-w-lg rounded-md border border-border bg-surface p-6">
      <div className="flex items-center gap-4">
        <span className="flex h-14 w-14 items-center justify-center rounded-sm bg-accent/15 font-mono text-lg font-bold text-accent">{initials}</span>
        <div>
          <p className="text-sm font-semibold">Avatar</p>
          <p className="text-xs text-text-muted">Generated from your name — uploads come with the profile API.</p>
        </div>
      </div>
      <label className="mt-6 block">
        <span className="mb-1 block text-sm font-medium">Full name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-sm border border-border bg-bg px-3 py-2 text-sm focus:border-accent focus:outline-none" />
      </label>
      <label className="mt-4 block">
        <span className="mb-1 block text-sm font-medium">Email</span>
        <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" className="w-full rounded-sm border border-border bg-bg px-3 py-2 text-sm focus:border-accent focus:outline-none" />
      </label>
      <div className="mt-6 flex justify-end">
        <button type="button" onClick={() => toast.success("Profile saved")} className="press rounded-sm bg-accent px-5 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover">Save</button>
      </div>
    </div>
  );
}

function SecurityTab() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [twoFactor, setTwoFactor] = useState(false);

  const changePassword = () => {
    if (!validPassword(next)) {
      toast.error("At least 8 characters, one letter, one number");
      return;
    }
    if (next !== confirm) {
      toast.error("New passwords don't match");
      return;
    }
    setCurrent(""); setNext(""); setConfirm("");
    toast.success("Password updated");
  };

  return (
    <div className="grid max-w-3xl gap-6 md:grid-cols-2">
      <div className="rounded-md border border-border bg-surface p-6">
        <h2 className="text-sm font-semibold">Change password</h2>
        <p className="mt-1 text-xs text-text-muted">At least 8 characters with a letter and a number.</p>
        <label className="mt-4 block">
          <span className="mb-1 block text-sm font-medium">Current password</span>
          <input value={current} onChange={(e) => setCurrent(e.target.value)} type="password" className="w-full rounded-sm border border-border bg-bg px-3 py-2 text-sm focus:border-accent focus:outline-none" />
        </label>
        <label className="mt-4 block">
          <span className="mb-1 block text-sm font-medium">New password</span>
          <input value={next} onChange={(e) => setNext(e.target.value)} type="password" className="w-full rounded-sm border border-border bg-bg px-3 py-2 text-sm focus:border-accent focus:outline-none" />
        </label>
        <label className="mt-4 block">
          <span className="mb-1 block text-sm font-medium">Confirm new password</span>
          <input value={confirm} onChange={(e) => setConfirm(e.target.value)} type="password" className="w-full rounded-sm border border-border bg-bg px-3 py-2 text-sm focus:border-accent focus:outline-none" />
        </label>
        <div className="mt-6 flex justify-end">
          <button type="button" onClick={changePassword} className="press rounded-sm bg-accent px-5 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover">Update password</button>
        </div>
      </div>
      <div className="rounded-md border border-border bg-surface p-6">
        <h2 className="text-sm font-semibold">Two-factor authentication</h2>
        <p className="mt-1 text-xs text-text-muted">Six-digit codes from your authenticator app at login. MVP+1 — toggle previews the flow.</p>
        <button type="button" onClick={() => setTwoFactor(!twoFactor)} className={cn("press mt-6 h-8 w-14 rounded-full border transition-colors", twoFactor ? "border-accent bg-accent" : "border-border bg-bg")} aria-pressed={twoFactor} aria-label="Toggle two-factor authentication">
          <span className={cn("block h-5 w-5 translate-y-[5px] rounded-full bg-text transition-transform", twoFactor ? "translate-x-8" : "translate-x-1")} />
        </button>
        <p className="mt-4 text-xs text-text-muted">{twoFactor ? "Enabled — codes from your authenticator app." : "Disabled — enable once the API ships."}</p>
      </div>
    </div>
  );
}

function NotificationsTab() {
  const [prefs, setPrefs] = useState({ billing: true, incidents: true, product: false });
  const items = [
    { key: "billing" as const, label: "Billing", desc: "Invoices, failed payments, plan changes." },
    { key: "incidents" as const, label: "Incidents", desc: "The status page moving, whatever the hour." },
    { key: "product" as const, label: "Product", desc: "New plans, capacity openings, feature drops." },
  ];

  return (
    <div className="max-w-lg rounded-md border border-border bg-surface">
      <ul className="divide-y divide-border">
        {items.map((i) => (
          <li key={i.key} className="flex items-center justify-between px-6 py-4">
            <div>
              <p className="text-sm font-medium">{i.label}</p>
              <p className="text-xs text-text-muted">{i.desc}</p>
            </div>
            <button type="button" onClick={() => setPrefs({ ...prefs, [i.key]: !prefs[i.key] })} className={cn("press h-7 w-12 rounded-full border transition-colors", prefs[i.key] ? "border-accent bg-accent" : "border-border bg-bg")} aria-pressed={prefs[i.key]} aria-label={`Toggle ${i.label} notifications`}>
              <span className={cn("block h-4 w-4 translate-y-[4.5px] rounded-full bg-text transition-transform", prefs[i.key] ? "translate-x-7" : "translate-x-1")} />
            </button>
          </li>
        ))}
      </ul>
      <div className="border-t border-border px-6 py-4 text-right">
        <button type="button" onClick={() => toast.success("Notification preferences saved")} className="press rounded-sm bg-accent px-5 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover">Save</button>
      </div>
    </div>
  );
}

function DangerTab() {
  const [open, setOpen] = useState(false);

  return (
    <div className="max-w-lg rounded-md border border-danger/40 bg-surface p-6">
      <h2 className="text-sm font-semibold text-danger">Delete account</h2>
      <p className="mt-1 text-xs text-text-muted">Removes every instance, key, ticket, and invoice. Invoices already issued stay on file for tax — your data does not. This cannot be undone.</p>
      <div className="mt-5 flex justify-end">
        <button type="button" onClick={() => setOpen(true)} className="press rounded-sm border border-danger/50 px-5 py-2 text-sm font-semibold text-danger hover:bg-danger/10">Delete account</button>
      </div>
      <ConfirmDialog
        open={open}
        title="Delete account forever?"
        body="Type ada.naira@example.com to confirm. Instances are destroyed, keys revoked, tickets closed."
        confirmLabel="Delete account"
        requireText="ada.naira@example.com"
        onClose={() => setOpen(false)}
        onConfirm={() => toast.info("Account deletion lands with the real API — nothing happened here.")}
      />
    </div>
  );
}