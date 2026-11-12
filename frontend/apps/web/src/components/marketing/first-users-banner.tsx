"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Sparkle } from "@phosphor-icons/react/dist/ssr";
import { cn } from "@nairacloud/ui";

const SEEN_KEY = "nc:first-users-banner-seen";

/**
 * Early-user promo banner. It is shown once per device on the landing page;
 * the discounted Standard and PRO prices themselves apply to everyone.
 */
export function FirstUsersBanner({ className }: { className?: string }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(SEEN_KEY)) return;
      window.localStorage.setItem(SEEN_KEY, "1");
      setVisible(true);
    } catch {
      setVisible(true);
    }
  }, []);

  if (!visible) return null;

  return (
    <div
      role="status"
      className={cn(
        "flex flex-col items-start justify-between gap-3 rounded-2xl border border-accent/30 bg-accent/[0.06] px-4 py-3.5 sm:flex-row sm:items-center sm:px-5",
        className
      )}
    >
      <div className="flex items-center gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent/15 text-accent">
          <Sparkle size={16} weight="fill" aria-hidden />
        </span>
        <p className="text-sm text-text">
          <span className="mr-2 inline-block rounded-full bg-accent/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-accent align-middle">
            First users only
          </span>
          <span className="align-middle">
            Basic, Standard and PRO are <span className="font-semibold">₦1,000 off</span>.
          </span>
        </p>
      </div>
      <Link
        href="/pricing"
        className="press inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-accent/30 px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent/10"
      >
        See pricing
        <ArrowRight size={12} weight="bold" aria-hidden />
      </Link>
    </div>
  );
}
