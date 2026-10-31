"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowsClockwise,
  BookOpen,
  ChartBar,
  Cloud,
  CreditCard,
  DotsThree,
  GearSix,
  Gift,
  House,
  Key,
  Lifebuoy,
  List,
  Receipt,
  SignOut,
  TerminalWindow,
  X,
} from "@phosphor-icons/react";
import { cn } from "@nairacloud/ui";
import { api } from "@/lib/api";
import { GraceBanner } from "./grace-banner";
import { Logo } from "./logo";
import { LinkButton } from "./dashboard/buttons";

type Item = { href: string; label: string; icon: typeof House };

const NAV: Array<{ head: string; items: Item[] }> = [
  {
    head: "Compute",
    items: [
      { href: "/dashboard", label: "Overview", icon: House },
      { href: "/dashboard/instances", label: "Instances", icon: Cloud },
      { href: "/dashboard/usage", label: "Usage", icon: ChartBar },
      { href: "/dashboard/ssh-keys", label: "SSH keys", icon: Key },
    ],
  },
  {
    head: "Billing",
    items: [
      { href: "/dashboard/billing", label: "Billing overview", icon: CreditCard },
      { href: "/dashboard/billing/subscriptions", label: "Subscriptions", icon: ArrowsClockwise },
      { href: "/dashboard/billing/invoices", label: "Invoices", icon: Receipt },
      { href: "/dashboard/billing/payment-methods", label: "Payment methods", icon: CreditCard },
    ],
  },
  {
    head: "Account",
    items: [
      { href: "/dashboard/referrals", label: "Earn credit", icon: Gift },
      { href: "/dashboard/api-keys", label: "API and keys", icon: TerminalWindow },
      { href: "/dashboard/support", label: "Support", icon: Lifebuoy },
      { href: "/dashboard/settings", label: "Settings", icon: GearSix },
      { href: "/docs", label: "Documentation", icon: BookOpen },
    ],
  },
];

const MOBILE_PRIMARY: Item[] = [
  { href: "/dashboard", label: "Home", icon: House },
  { href: "/dashboard/instances", label: "Instances", icon: Cloud },
  { href: "/dashboard/usage", label: "Usage", icon: ChartBar },
  { href: "/dashboard/billing", label: "Billing", icon: CreditCard },
];

const TITLES: Record<string, string> = {
  "/dashboard": "Overview",
  "/dashboard/instances": "Instances",
  "/dashboard/instances/new": "New instance",
  "/dashboard/usage": "Usage",
  "/dashboard/ssh-keys": "SSH keys",
  "/dashboard/billing": "Billing",
  "/dashboard/billing/invoices": "Invoices",
  "/dashboard/billing/payment-methods": "Payment methods",
  "/dashboard/billing/subscriptions": "Subscriptions",
  "/dashboard/referrals": "Earn credit",
  "/dashboard/api-keys": "API and keys",
  "/dashboard/support": "Support",
  "/dashboard/settings": "Settings",
};

function isActivePath(pathname: string, href: string): boolean {
  if (href === "/dashboard" || href === "/dashboard/billing") return pathname === href;
  return pathname === href || pathname.startsWith(href + "/");
}

export function DashboardShell({ name, email, children }: { name: string | null; email?: string | null; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  // SSR /auth/me accepts an expired access JWT via the refresh cookie; API
  // routes do not. Rotate once before child XHRs so instance/ssh-keys/subs
  // are not stampeded with 401s after 15 minutes.
  const [sessionReady, setSessionReady] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 12_000);
    void (async () => {
      try {
        // Body-less refresh (same as api-client doRefresh). Avoids gzip/`{}`
        // POST quirks that left this screen stuck on "Restoring session…".
        const res = await fetch("/v1/auth/refresh", {
          method: "POST",
          credentials: "include",
          signal: ctrl.signal,
        });
        if (!res.ok) throw new Error("refresh failed");
        if (!cancelled) setSessionReady(true);
      } catch {
        if (!cancelled) window.location.assign("/login");
      } finally {
        window.clearTimeout(timer);
      }
    })();
    return () => {
      cancelled = true;
      ctrl.abort();
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!profileOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [profileOpen]);

  useEffect(() => {
    setMoreOpen(false);
    setProfileOpen(false);
  }, [pathname]);

  async function signOut() {
    try {
      await api().post("/v1/auth/logout");
    } catch {
      // Session cookies are gone either way; still send the user home.
    }
    setProfileOpen(false);
    toast.success("You've been signed out");
    router.push("/login");
    router.refresh();
  }

  const initial = (name?.trim()?.[0] ?? "N").toUpperCase();
  const title =
    TITLES[pathname] ??
    (pathname.startsWith("/dashboard/instances/")
      ? "Instance"
      : pathname.startsWith("/dashboard/support/")
        ? "Support"
        : "Overview");

  const NavLinks = ({ onNavigate, collapsed = false }: { onNavigate?: () => void; collapsed?: boolean }) => (
    <div className={cn(collapsed ? "space-y-4" : "space-y-7")}>
      {NAV.map((group) => (
        <div key={group.head}>
          {!collapsed ? <p className="px-3 pb-2 text-xs font-medium text-text-disabled">{group.head}</p> : null}
          <ul className="space-y-0.5">
            {group.items.map((it) => {
              const active = isActivePath(pathname, it.href);
              return (
                <li key={it.href}>
                  <Link
                    href={it.href}
                    aria-current={active ? "page" : undefined}
                    title={collapsed ? it.label : undefined}
                    className={cn(
                      "group relative flex h-9 items-center gap-2.5 rounded-md text-[13px] transition-colors",
                      collapsed ? "justify-center px-0" : "px-3",
                      active
                        ? "bg-nav-active font-medium text-text"
                        : "text-text-muted hover:bg-nav-hover hover:text-text-hover",
                    )}
                    {...(onNavigate ? { onClick: onNavigate } : {})}
                  >
                    {active && !collapsed ? (
                      <span aria-hidden className="absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full bg-accent" />
                    ) : null}
                    <it.icon
                      size={16}
                      weight={active ? "fill" : "regular"}
                      className={cn("shrink-0", active ? "text-accent" : "text-text-muted group-hover:text-text-hover")}
                      aria-hidden
                    />
                    {!collapsed ? <span className="truncate">{it.label}</span> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );

  // Desktop locks the shell to the viewport height so only <main> scrolls.
  if (!sessionReady) {
    return (
      <div className="dashboard flex min-h-[100dvh] items-center justify-center bg-bg text-sm text-text-muted">
        Restoring session…
      </div>
    );
  }

  return (
    <div className="dashboard min-h-[100dvh] bg-bg lg:flex lg:h-[100dvh] lg:overflow-hidden">
      <aside
        onMouseEnter={() => setSidebarCollapsed(false)}
        onMouseLeave={() => setSidebarCollapsed(true)}
        className={cn(
          "hidden shrink-0 flex-col border-r border-border-subtle bg-sidebar transition-[width] duration-200 ease-out lg:flex",
          sidebarCollapsed ? "w-16" : "w-[236px]",
        )}
      >
        <div className={cn("flex h-16 items-center", sidebarCollapsed ? "justify-center px-0" : "px-5")}>
          <Logo size="sm" showText={!sidebarCollapsed} />
        </div>
        <nav aria-label="Dashboard" className="min-h-0 flex-1 overflow-y-auto px-2 pb-4 pt-2">
          <NavLinks collapsed={sidebarCollapsed} />
        </nav>
        <div className="space-y-3 border-t border-border-subtle p-3">
          <LinkButton
            href="/dashboard/instances/new"
            aria-label={sidebarCollapsed ? "Create instance" : undefined}
            title={sidebarCollapsed ? "Create instance" : undefined}
            className={cn("w-full", sidebarCollapsed && "px-0")}
          >
            {sidebarCollapsed ? <span aria-hidden className="text-base leading-none">+</span> : "Create instance"}
          </LinkButton>
          <div className={cn("flex items-center gap-2.5 rounded-md", sidebarCollapsed ? "justify-center px-0 py-1.5" : "px-2 py-1.5")}>
            <span
              title={sidebarCollapsed ? (name ?? "Customer") : undefined}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border-subtle bg-surface text-xs font-medium text-text-secondary"
            >
              {initial}
            </span>
            {!sidebarCollapsed ? (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium text-text-secondary">{name ?? "Customer"}</span>
                  <span className="block truncate text-xs text-text-muted">{email ?? "Signed in"}</span>
                </span>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="rounded-sm p-1.5 text-text-muted transition-colors hover:bg-surface-hover hover:text-text"
                  aria-label="Sign out"
                  title="Sign out"
                >
                  <SignOut size={14} />
                </button>
              </>
            ) : null}
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-border-subtle bg-topnav/90 px-4 backdrop-blur-xl lg:px-8">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              className="rounded-sm p-2 text-text-muted transition-colors hover:bg-surface-hover hover:text-text lg:hidden"
              aria-label="Open menu"
            >
              <List size={18} />
            </button>
            <span className="hidden text-sm font-medium text-text lg:inline">{title}</span>
            <p className="truncate text-sm font-medium text-text lg:hidden">{title}</p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/docs"
              className="hidden text-xs text-text-muted transition-colors hover:text-text sm:inline"
            >
              Documentation
            </Link>
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                aria-haspopup="menu"
                aria-expanded={profileOpen}
                aria-label={`Account menu for ${name ?? "customer"}`}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-border-subtle bg-surface text-xs font-medium text-text-secondary transition-colors hover:border-border-hover hover:text-text"
                data-testid="user-menu"
              >
                {initial}
              </button>
              {profileOpen ? (
                <div
                  role="menu"
                  className="absolute right-0 top-11 z-50 w-60 overflow-hidden rounded-lg border border-border-subtle bg-card shadow-[var(--shadow-pop)]"
                >
                  <div className="border-b border-border-subtle px-3.5 py-3">
                    <p className="truncate text-sm font-medium text-text">{name ?? "Customer"}</p>
                    <p className="truncate text-xs text-text-muted">{email ?? "Signed in"}</p>
                  </div>
                  <div className="p-1.5">
                    <Link
                      href="/dashboard/settings"
                      role="menuitem"
                      className="flex w-full items-center gap-2 rounded-sm px-2.5 py-2 text-sm text-text-muted transition-colors hover:bg-surface-hover hover:text-text"
                    >
                      <GearSix size={14} />
                      Settings
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void signOut()}
                      className="flex w-full items-center gap-2 rounded-sm px-2.5 py-2 text-sm text-text-muted transition-colors hover:bg-surface-hover hover:text-text"
                    >
                      <SignOut size={14} />
                      Sign out
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto outline-none" tabIndex={-1}>
          <GraceBanner />
          <div className="mx-auto w-full max-w-[1280px] px-5 pb-28 pt-6 sm:px-8 lg:px-10 lg:pb-12 lg:pt-9">
            {children}
          </div>
        </main>
      </div>

      {moreOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" className="absolute inset-0 bg-sidebar/80 backdrop-blur-sm" aria-label="Close menu" onClick={() => setMoreOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[calc(100%-3rem)] flex-col border-r border-border-subtle bg-card">
            <div className="flex h-16 items-center justify-between border-b border-border-subtle px-4">
              <Logo size="sm" />
              <button type="button" onClick={() => setMoreOpen(false)} className="rounded-sm p-2 text-text-muted hover:bg-surface-hover hover:text-text" aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <nav aria-label="Mobile menu" className="min-h-0 flex-1 overflow-y-auto px-2 py-5">
              <NavLinks onNavigate={() => setMoreOpen(false)} />
            </nav>
            <div className="space-y-2 border-t border-border-subtle p-3">
              <LinkButton href="/dashboard/instances/new" className="w-full" onClick={() => setMoreOpen(false)}>
                Create instance
              </LinkButton>
            </div>
          </aside>
        </div>
      ) : null}

      <nav
        aria-label="Mobile"
        className="fixed bottom-3 left-3 right-3 z-40 flex h-14 items-center justify-around rounded-mobile-nav border border-border-subtle bg-mobile-nav px-2 shadow-[var(--shadow-pop)] lg:hidden"
      >
        {MOBILE_PRIMARY.map((it) => {
          const active = isActivePath(pathname, it.href);
          return (
            <Link
              key={it.href}
              href={it.href}
              className={cn(
                "flex min-w-[58px] flex-col items-center gap-0.5 rounded-md px-2 py-1.5 text-[11px] transition-colors",
                active ? "text-text" : "text-text-muted",
              )}
            >
              <it.icon size={19} weight={active ? "fill" : "regular"} className={active ? "text-accent" : undefined} />
              <span>{it.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className="flex min-w-[58px] flex-col items-center gap-0.5 rounded-md px-2 py-1.5 text-[11px] text-text-muted transition-colors hover:text-text"
        >
          <DotsThree size={19} weight="bold" />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}
