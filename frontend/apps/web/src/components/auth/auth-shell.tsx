import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { formatNaira } from "@nairacloud/ui";
import { PLAN_NAIRA } from "@/lib/plans";
import { ProvisioningNotice } from "@/components/shared/provisioning-notice";
import { ThemeToggle } from "@/components/shared/theme-toggle";

export function Logo() {
  return (
    <Link href="/" className="inline-flex items-center gap-2.5" aria-label="NairaCloud home">
      <Image
        src="/logo.png"
        alt=""
        width={28}
        height={28}
        priority
        className="size-7 object-contain"
      />
      <span className="text-xl font-semibold tracking-tight text-foreground">
        NairaCloud
      </span>
    </Link>
  );
}

const STEPS = [
  { label: `Plan · Starter · ${formatNaira(PLAN_NAIRA.starter)}/mo`, meta: "paid", done: true },
  { label: "Image · Ubuntu 24.04 LTS", meta: "ok", done: true },
  { label: "SSH key authorized", meta: "ok", done: true },
  { label: "Provisioning cluster…", meta: "live", done: false },
];

function Showcase() {
  return (
    <div className="relative hidden overflow-hidden rounded-[28px] bg-[radial-gradient(120%_90%_at_15%_0%,#d1fae5_0%,#86efac_32%,#4ade80_66%,#22c55e_100%)] lg:flex lg:flex-col">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_40%_at_80%_100%,rgba(0,0,0,0.18),transparent)]" />

      <div className="relative z-10 px-12 pt-14">
        <span className="inline-flex items-center gap-2 rounded-full bg-black/10 px-3 py-1 text-xs font-medium text-neutral-900 backdrop-blur">
          <span className="h-1.5 w-1.5 rounded-full bg-neutral-900" />
          Priced in naira
        </span>
        <h2 className="mt-6 max-w-md text-4xl font-semibold leading-[1.08] tracking-tight text-neutral-950 xl:text-5xl">
          Build, deploy and run your apps on one lightweight developer cloud.
        </h2>
        <p className="mt-4 max-w-sm text-base leading-relaxed text-neutral-800">
          Pick a plan or migrate an existing server. Pay with Paystack, SSH in —
          billed in NGN with no FX markup.
        </p>
      </div>

      <div className="relative z-10 mt-auto pl-12 pt-12">
        <div className="rounded-tl-2xl border border-b-0 border-r-0 border-white/10 bg-[#0a0a0a] shadow-2xl shadow-black/50">
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
            <div className="flex items-center gap-3">
              <div className="flex gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
              </div>
              <span className="font-mono text-[11px] text-white/60">
                nairacloud / my-site / provision
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#86efac]/50 px-2.5 py-0.5 font-mono text-[10px] tracking-widest text-[#86efac]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#86efac]" />
              BOOTING
            </span>
          </div>

          <div className="space-y-1 px-5 py-5">
            <p className="mb-3 text-sm font-medium text-white">
              https://my-site.nairacloud.xyz
            </p>
            {STEPS.map((s) => (
              <div
                key={s.label}
                className="flex items-center justify-between rounded-lg px-3 py-2.5 text-[13px] odd:bg-white/[0.03]"
              >
                <span className="flex items-center gap-3 text-white/80">
                  {s.done ? (
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                      <path
                        d="M3 7.5l2.5 2.5L11 4.5"
                        stroke="#86efac"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  ) : (
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/15 border-t-[#86efac]" />
                  )}
                  {s.label}
                </span>
                <span className="font-mono text-[11px] text-white/40">
                  {s.meta}
                </span>
              </div>
            ))}
            <div className="mt-3 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5 font-mono text-[12px] text-white/55">
              <span className="text-[#86efac]">$</span> ssh root@62.171.x.x -p 22004
            </div>
            <div className="h-16" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <main className="relative min-h-screen bg-background text-foreground lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-4 lg:p-4">
      <section className="relative flex min-h-screen flex-col overflow-hidden px-6 py-8 sm:px-10 lg:min-h-0 lg:px-14">
        {/* ambient green glow, same tone as the landing page header */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(60%_100%_at_50%_0%,rgba(134,239,172,0.16),transparent)]" />

        <header className="relative flex items-center justify-between">
          <Logo />
          <div className="flex items-center gap-3">
          <ThemeToggle />
          <Link
            href="/"
            className="text-sm text-muted-foreground transition hover:text-foreground"
          >
            ← Back to home
          </Link>
          </div>
        </header>

        <div className="relative mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-12">
          <ProvisioningNotice className="mb-6" />
          <h1 className="text-[2rem] font-semibold leading-tight tracking-tight sm:text-4xl">
            {title}
          </h1>
          <p className="mt-2.5 text-[15px] leading-relaxed text-muted-foreground">
            {subtitle}
          </p>

          <div className="mt-8">{children}</div>

          <p className="mt-8 text-center text-sm text-muted-foreground">{footer}</p>
        </div>

        <p className="relative text-center text-xs text-muted-foreground">
          © 2026 NairaCloud. All rights reserved.
        </p>
      </section>

      <Showcase />
    </main>
  );
}
