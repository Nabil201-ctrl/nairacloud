"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import { Logo } from "./logo";
import { cn } from "@nairacloud/ui";

interface AuthLayoutProps {
  children: ReactNode;
  headline: string;
  subtext: string;
  formSide?: "left" | "right";
  visualTagline?: string;
}

export function AuthLayout({
  children,
  headline,
  subtext,
  formSide = "left",
  visualTagline = "Your cloud. Built for Nigeria.",
}: AuthLayoutProps) {
  const isFormLeft = formSide === "left";

  return (
    <div className="relative min-h-[100dvh] w-full bg-bg text-text page-fade flex flex-col md:flex-row overflow-x-hidden">
      {/* ─────────────────────────────────────────────────────────────
          FORM PANEL (~45% on desktop, full width on mobile)
          ───────────────────────────────────────────────────────────── */}
      <div
        className={cn(
          "relative z-10 flex min-h-[100dvh] w-full flex-col justify-between px-6 py-8 sm:px-10 sm:py-10 md:w-[48%] lg:w-[44%] xl:w-[42%] 2xl:w-[40%]",
          isFormLeft ? "md:order-1" : "md:order-2",
        )}
      >
        {/* Top: Logo */}
        <header className="flex items-center justify-start">
          <Logo />
        </header>

        {/* Center: Auth form container */}
        <main className="mx-auto my-auto w-full max-w-[380px] sm:max-w-[400px] py-8">
          <div className="space-y-2">
            <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-text sm:text-[26px]">
              {headline}
            </h1>
            <p className="text-[13px] text-muted leading-relaxed">
              {subtext}
            </p>
          </div>

          <div className="mt-8">{children}</div>
        </main>

        {/* Bottom: Reassurance microcopy */}
        <footer className="pt-4 text-center md:text-left">
          <p className="font-mono text-[11px] text-muted/65 tracking-tight">
            Naira billing &middot; Paystack secured &middot; SSH-key auth
          </p>
        </footer>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          HERO VISUAL PANEL (~55% on desktop, hidden on mobile <768px)
          ───────────────────────────────────────────────────────────── */}
      <div
        className={cn(
          "relative hidden md:flex min-h-[100dvh] flex-1 overflow-hidden select-none",
          isFormLeft ? "md:order-2" : "md:order-1",
        )}
        aria-hidden="true"
      >
        {/* Full-bleed server visual */}
        <div className="absolute inset-0">
          <Image
            src="/authside.png"
            alt=""
            fill
            priority
            quality={90}
            sizes="(min-width: 768px) 58vw, 100vw"
            className="object-cover object-center"
          />
        </div>

        {/* Seamless edge gradients — eliminates hard seam with form panel */}
        <div
          className={cn(
            "pointer-events-none absolute inset-0 z-[1]",
            isFormLeft
              ? "bg-gradient-to-r from-bg via-bg/40 to-transparent"
              : "bg-gradient-to-l from-bg via-bg/40 to-transparent",
          )}
        />
        {/* Top and bottom subtle vignette overlays */}
        <div className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-b from-bg/60 via-transparent to-bg/80" />
        <div className="pointer-events-none absolute inset-0 z-[1] bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(10,10,11,0.5)_100%)]" />

        {/* Asymmetrical floating "glass" UI chips */}
        <div className="relative z-[2] flex h-full w-full flex-col justify-between p-10 lg:p-14">
          {/* Ambient chips container (asymmetric layout) */}
          <div className="relative h-full w-full">
            {/* Chip 1: Instance Status (top-left/upper) */}
            <div
              className={cn(
                "absolute rounded-lg border border-border/80 bg-surface/75 px-3.5 py-2.5 shadow-2xl backdrop-blur-md transition-opacity duration-300",
                "text-[12px] font-mono tracking-tight text-text/90",
                isFormLeft ? "top-[18%] left-[8%] lg:left-[12%]" : "top-[18%] right-[8%] lg:right-[12%]",
              )}
              style={{ opacity: 0.82 }}
            >
              <div className="flex items-center gap-2.5">
                <span className="inline-block h-2 w-2 rounded-full bg-accent status-pulse shrink-0" />
                <span className="font-semibold text-accent text-[11px] uppercase tracking-wider">RUNNING</span>
                <span className="text-muted/40">&middot;</span>
                <span className="text-text/80">2 vCPU &middot; 4GB RAM</span>
              </div>
            </div>

            {/* Chip 2: IP fragment (middle-right) */}
            <div
              className={cn(
                "absolute rounded-lg border border-border/80 bg-surface/75 px-3.5 py-2 shadow-xl backdrop-blur-md",
                "text-[12px] font-mono text-text/80",
                isFormLeft ? "top-[48%] right-[10%] lg:right-[14%]" : "top-[48%] left-[10%] lg:left-[14%]",
              )}
              style={{ opacity: 0.78 }}
            >
              <div className="flex items-center gap-2">
                <span className="text-muted/60 text-[10px] tracking-wider uppercase">LOS-1</span>
                <span className="text-muted/40">&middot;</span>
                <span className="tracking-wide">IP 105.112.4.xx</span>
              </div>
            </div>

            {/* Chip 3: Provisioning benchmark (lower-left) */}
            <div
              className={cn(
                "absolute rounded-lg border border-border/80 bg-surface/75 px-3.5 py-2 shadow-xl backdrop-blur-md",
                "text-[12px] font-mono text-text/80",
                isFormLeft ? "bottom-[22%] left-[12%] lg:left-[16%]" : "bottom-[22%] right-[12%] lg:right-[16%]",
              )}
              style={{ opacity: 0.75 }}
            >
              <div className="flex items-center gap-2">
                <span className="text-accent/90">&uarr;</span>
                <span>Provisioned in 42s</span>
              </div>
            </div>
          </div>

          {/* Bottom quiet copy */}
          <div className="font-mono text-[12px] text-muted/70 tracking-tight">
            {visualTagline}
          </div>
        </div>
      </div>
    </div>
  );
}
