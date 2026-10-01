"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { List, X } from "@phosphor-icons/react/dist/ssr";
import { cn } from "@nairacloud/ui";
import { Logo } from "@/components/logo";
import { SidebarNavigation } from "@/components/sidebar-navigation";
import { SidebarBottomCTA } from "@/components/sidebar-bottom-cta";
import { SearchBar } from "@/components/search-bar";
import { WAITLIST_URL } from "@/lib/site";

export function DocsShell({
  children,
  rightRail,
}: {
  children: React.ReactNode;
  rightRail?: React.ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isNarrow, setIsNarrow] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const sync = () => setIsNarrow(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (sidebarOpen) document.body.style.overflow = "hidden";
    else document.body.style.overflow = "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [sidebarOpen]);

  return (
    <div className="min-h-screen bg-bg text-text">
      <header className="sticky top-0 z-40 border-b border-border bg-bg/90 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-[88rem] items-center gap-3 px-4 sm:px-6">
          <button
            type="button"
            className="flex h-9 w-9 items-center justify-center rounded-md text-text-muted hover:bg-nav-hover hover:text-text lg:hidden"
            aria-label="Open documentation menu"
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen(true)}
          >
            <List size={20} />
          </button>

          <div className="flex items-center gap-2.5 shrink-0">
            <Logo size="sm" />
            <span className="hidden sm:inline text-[12px] font-medium text-text-muted">/</span>
            <Link
              href="/docs"
              className="hidden sm:inline text-[13px] font-semibold text-text hover:text-accent transition-colors"
            >
              Docs
            </Link>
          </div>

          <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-1 sm:gap-2 md:justify-between md:gap-4">
            <div className="hidden min-w-0 flex-1 justify-center md:flex">
              <div className="w-full max-w-md">
                <SearchBar enableShortcut={!isNarrow} />
              </div>
            </div>
            <div className="flex items-center gap-1 sm:gap-2">
              <div className="md:hidden">
                <SearchBar isMobile enableShortcut={isNarrow} />
              </div>
              <Link
                href="/pricing"
                className="hidden sm:inline rounded-md px-2.5 py-1.5 text-[13px] font-medium text-text-muted hover:bg-nav-hover hover:text-text transition-colors"
              >
                Pricing
              </Link>
              <Link
                href="/status"
                className="hidden lg:inline rounded-md px-2.5 py-1.5 text-[13px] font-medium text-text-muted hover:bg-nav-hover hover:text-text transition-colors"
              >
                Status
              </Link>
              <a
                href={WAITLIST_URL}
                className="hidden sm:inline rounded-md px-2.5 py-1.5 text-[13px] font-medium text-text-muted hover:text-text transition-colors"
              >
                Join waitlist
              </a>
              <Link
                href="/dashboard"
                className="press inline-flex items-center rounded-md bg-text px-3 py-1.5 text-[12px] font-semibold text-bg hover:opacity-90 transition-opacity"
              >
                Dashboard
              </Link>
            </div>
          </div>
        </div>
      </header>

      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Documentation menu">
          <button
            type="button"
            className="absolute inset-0 bg-black/70"
            aria-label="Close documentation menu"
            onClick={() => setSidebarOpen(false)}
          />
          <aside
            className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-border bg-sidebar shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-14 items-center justify-between border-b border-border px-4">
              <Logo size="sm" />
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-md text-text-muted hover:bg-nav-hover hover:text-text"
                aria-label="Close documentation menu"
              >
                <X size={18} />
              </button>
            </div>
            <SidebarNavigation onNavigate={() => setSidebarOpen(false)} />
            <SidebarBottomCTA />
          </aside>
        </div>
      )}

      <div className="mx-auto flex max-w-[88rem]">
        <aside
          className={cn(
            "hidden lg:flex sticky top-14 h-[calc(100vh-3.5rem)] w-64 shrink-0 flex-col",
            "border-r border-border bg-sidebar"
          )}
        >
          <SidebarNavigation />
          <SidebarBottomCTA />
        </aside>

        <div className="min-w-0 flex-1">
          <div
            className={cn(
              "px-4 py-8 sm:px-6 lg:px-8",
              rightRail
                ? "mx-auto flex w-full max-w-6xl justify-center gap-10"
                : "mx-auto max-w-3xl"
            )}
          >
            <div className="min-w-0 w-full max-w-3xl">{children}</div>
            {rightRail ? (
              <aside className="hidden w-56 shrink-0 xl:block" aria-label="On this page">
                {rightRail}
              </aside>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
