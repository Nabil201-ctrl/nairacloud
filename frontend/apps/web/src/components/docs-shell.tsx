"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { List, X } from "@phosphor-icons/react/dist/ssr";
import { cn } from "@nairacloud/ui";
import { Logo } from "@/components/logo";
import { SidebarNavigation } from "@/components/sidebar-navigation";
import { MarketingAuthActions } from "@/components/marketing/auth-actions";
import { ThemeToggle } from "@/components/shared/theme-toggle";

export function DocsShell({
  children,
  rightRail,
}: {
  children: React.ReactNode;
  rightRail?: React.ReactNode;
}) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (sidebarOpen) document.body.style.overflow = "hidden";
    else document.body.style.overflow = "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [sidebarOpen]);

  const linkClass = (href: string) =>
    cn(
      "transition-colors",
      pathname === href || (href !== "/docs" && pathname.startsWith(href))
        ? "text-text font-semibold"
        : "text-text-secondary hover:text-text",
    );

  return (
    <div className="min-h-screen bg-bg text-text">
      <header className="sticky top-0 z-40 border-b border-border bg-bg/90 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-[90rem] items-center gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-text-muted hover:bg-surface-hover hover:text-text lg:hidden"
              aria-label="Open documentation menu"
              aria-expanded={sidebarOpen}
              onClick={() => setSidebarOpen(true)}
            >
              <List size={20} />
            </button>

            <Logo size="sm" />
          </div>

          <nav aria-label="Main Documentation" className="ml-2 hidden items-center gap-5 text-[13px] font-medium md:flex">
            <Link href="/docs" className={linkClass("/docs")}>
              Documentation
            </Link>
            <Link href="/docs/getting-started" className={linkClass("/docs/getting-started")}>
              Guides
            </Link>
            <Link href="/docs/api-reference" className={linkClass("/docs/api-reference")}>
              API Reference
            </Link>
            <Link href="/docs/account" className={linkClass("/docs/account")}>
              Account
            </Link>
          </nav>

          <div className="ml-auto flex items-center gap-3">
            <ThemeToggle />
            <MarketingAuthActions tone="docs" />
          </div>
        </div>
      </header>

      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Documentation menu">
          <button
            type="button"
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            aria-label="Close documentation menu"
            onClick={() => setSidebarOpen(false)}
          />
          <aside
            className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-border bg-bg shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-14 items-center justify-between border-b border-border px-4">
              <Logo size="sm" />
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-text-muted hover:bg-surface-hover hover:text-text"
                aria-label="Close documentation menu"
              >
                <X size={18} />
              </button>
            </div>
            <SidebarNavigation onNavigate={() => setSidebarOpen(false)} />
          </aside>
        </div>
      )}

      <div className="mx-auto flex max-w-[90rem]">
        <aside
          className={cn(
            "hidden lg:flex sticky top-14 h-[calc(100vh-3.5rem)] w-64 shrink-0 flex-col",
            "border-r border-border bg-bg"
          )}
        >
          <SidebarNavigation />
        </aside>

        <div className="min-w-0 flex-1 px-4 py-8 sm:px-6 lg:px-10">
          <div
            className={cn(
              rightRail
                ? "mx-auto flex w-full max-w-6xl items-start gap-12"
                : "mx-auto max-w-3xl"
            )}
          >
            <div className="min-w-0 flex-1">{children}</div>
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
