"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { 
  BookOpen, ChartBar, Cloud, CreditCard, GearSix, 
  House, Key, Lifebuoy, Receipt, TerminalWindow, 
  Wallet, List, X, Bell, MagnifyingGlass, Gift, SignOut
} from "@phosphor-icons/react";
import { cn } from "@nairacloud/ui";
import { api } from "@/lib/api";
import { GraceBanner } from "./grace-banner";
import { Logo } from "./logo";

type Item = { href?: string; label: string; icon: typeof House };

const NAV: Array<{ head?: string; items: Item[] }> = [
  {
    items: [
      { href: "/dashboard", label: "Overview", icon: House },
      { href: "/dashboard/instances", label: "Instances", icon: Cloud },
      { href: "/dashboard/ssh-keys", label: "SSH Keys", icon: Key },
    ],
  },
  {
    head: "Billing",
    items: [
      { href: "/dashboard/billing/wallet", label: "Wallet", icon: Wallet },
      { href: "/dashboard/billing/invoices", label: "Invoices", icon: Receipt },
    ],
  },
  {
    head: "Account",
    items: [
      { href: "/dashboard/referrals", label: "Earn Credit", icon: Gift },
      { href: "/dashboard/api-keys", label: "API & Keys", icon: TerminalWindow },
      { href: "/dashboard/support", label: "Support", icon: Lifebuoy },
      { href: "/dashboard/settings", label: "Settings", icon: GearSix },
      { href: "/docs", label: "Documentation", icon: BookOpen },
    ],
  },
];

const TITLES: Record<string, string> = {
  "/dashboard": "Overview",
  "/dashboard/instances": "Instances",
  "/dashboard/instances/new": "Deploy Instance",
  "/dashboard/ssh-keys": "SSH Keys",
  "/dashboard/billing/wallet": "Wallet",
  "/dashboard/billing/invoices": "Invoices",
  "/dashboard/referrals": "Earn Credit",
  "/dashboard/api-keys": "API & Keys",
  "/dashboard/support": "Support",
  "/dashboard/settings": "Settings",
};

export function DashboardShell({ name, email, children }: { name: string | null; email?: string | null; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  const profileRef = useRef<HTMLDivElement>(null);
  const sidebarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!profileOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [profileOpen]);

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
  const title = TITLES[pathname] ?? (pathname.startsWith("/dashboard/instances/") ? "Instance" : pathname.startsWith("/dashboard/support/") ? "Support" : "Dashboard");

  const NavLinks = ({ collapsed }: { collapsed: boolean }) => (
    <>
      {NAV.map((group, gi) => (
        <div key={gi} className="mb-6 last:mb-0">
          {!collapsed && group.head && <p className="px-3 pb-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-text-muted/70">{group.head}</p>}
          <ul className="space-y-1">
            {group.items.map((it) => {
              const active = it.href ? it.href === pathname || (it.href !== "/dashboard" && pathname.startsWith(it.href + "/")) : false;
              
              const inner = (
                <>
                  <it.icon size={18} weight={active ? "fill" : "regular"} className={cn("transition-colors flex-shrink-0", active ? "text-accent" : "text-text-muted group-hover:text-text")} aria-hidden />
                  {!collapsed && <span className={cn("font-medium transition-colors truncate", active ? "text-text" : "text-text-muted group-hover:text-text")}>{it.label}</span>}
                  {!collapsed && !it.href && <span className="ml-auto rounded-sm border border-border bg-surface px-1.5 py-0.5 font-mono text-[9px] uppercase text-text-muted">soon</span>}
                </>
              );

              return (
                <li key={it.label} className="relative">
                  {active && (
                    <div className="absolute inset-y-1 left-0 w-0.5 rounded-r-full bg-accent" aria-hidden />
                  )}
                  {it.href ? (
                    <a 
                      href={it.href} 
                      aria-current={active ? "page" : undefined} 
                      className={cn(
                        "group flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                        active ? "bg-surface-hover/50" : "hover:bg-surface-hover/30",
                        collapsed && "justify-center"
                      )}
                      onClick={() => setMobileOpen(false)}
                    >
                      {inner}
                    </a>
                  ) : (
                    <span aria-disabled className={cn(
                      "group flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm opacity-50",
                      collapsed && "justify-center"
                    )}>
                      {inner}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </>
  );

  return (
    <div className="min-h-[100dvh] bg-bg md:flex">
      
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-bg/80 backdrop-blur-sm" onClick={() => setMobileOpen(false)} aria-hidden />
          <aside className="relative flex w-72 max-w-[calc(100%-3rem)] flex-col border-r border-border bg-surface shadow-2xl">
            <div className="flex h-16 items-center justify-between px-4 border-b border-border">
              <Logo />
              <button onClick={() => setMobileOpen(false)} className="p-2 text-text-muted hover:text-text">
                <X size={20} />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-6">
              <NavLinks collapsed={false} />
            </nav>
            <div className="space-y-2 border-t border-border p-4">
              <a href="/dashboard/instances/new" className="press flex w-full items-center justify-center rounded-md bg-accent px-4 py-2.5 text-sm font-bold text-accent-fg hover:bg-accent-hover transition-colors">+ Deploy Instance</a>
              <button type="button" onClick={() => void signOut()} className="group flex w-full items-center justify-center gap-2 rounded-md border border-border px-4 py-2.5 text-sm font-medium text-text-muted hover:bg-surface-hover/50 hover:text-text transition-colors">
                <SignOut size={16} className="group-hover:translate-x-0.5 transition-transform" />
                Sign out
              </button>
            </div>
          </aside>
        </div>
      )}

      <aside
        ref={sidebarRef}
        onMouseEnter={() => setSidebarCollapsed(false)}
        onMouseLeave={() => setSidebarCollapsed(true)}
        className={cn(
          "hidden shrink-0 flex-col border-r border-border bg-surface/30 md:flex transition-all duration-200 ease-in-out",
          sidebarCollapsed ? "w-16" : "w-64"
        )}
      >
        <div className={cn("flex h-16 items-center transition-all duration-200", sidebarCollapsed ? "px-3 justify-center" : "px-6")}>
          <Logo />
        </div>
        <nav aria-label="Dashboard" className="flex-1 overflow-y-auto px-2 py-4">
          <NavLinks collapsed={sidebarCollapsed} />
        </nav>
        <div className={cn("space-y-2 border-t border-border transition-all duration-200", sidebarCollapsed ? "p-2" : "p-4")}>
          <a
            href="/dashboard/instances/new"
            className={cn(
              "press flex items-center justify-center rounded-md bg-accent px-4 py-2.5 text-sm font-bold text-accent-fg hover:bg-accent-hover transition-colors",
              sidebarCollapsed ? "w-full px-0" : "w-full"
            )}
          >
            {!sidebarCollapsed && <span>+ Deploy Instance</span>}
            {sidebarCollapsed && <span className="text-center">+</span>}
          </a>
          <button
            type="button"
            onClick={() => void signOut()}
            className={cn(
              "group flex items-center justify-center gap-2 rounded-md border border-border px-4 py-2.5 text-sm font-medium text-text-muted hover:bg-surface-hover/50 hover:text-text transition-colors",
              sidebarCollapsed ? "w-full px-0" : "w-full"
            )}
          >
            <SignOut size={16} className="group-hover:translate-x-0.5 transition-transform" />
            {!sidebarCollapsed && <span>Sign out</span>}
          </button>
        </div>
      </aside>
      
      <div className="min-w-0 flex-1 flex flex-col">
        <header className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-border/70 bg-bg/80 px-4 backdrop-blur-md md:px-8">
          
          <div className="flex items-center gap-3">
            <button onClick={() => setMobileOpen(true)} className="md:hidden p-1.5 text-text-muted hover:text-text rounded-md hover:bg-surface-hover transition-colors">
              <List size={20} />
            </button>
            <p className="font-semibold hidden md:block">{title}</p>
          </div>
          
          <div className="flex items-center gap-4">
            <button className="hidden md:flex items-center gap-2 rounded-md border border-border bg-surface-hover/30 px-3 py-1.5 text-sm text-text-muted hover:bg-surface-hover hover:text-text transition-colors w-64 group">
              <MagnifyingGlass size={16} className="text-text-muted group-hover:text-text transition-colors" />
              <span>Search instances...</span>
              <div className="ml-auto flex gap-1 font-mono text-[10px] uppercase text-text-muted group-hover:text-text transition-colors">
                <kbd className="rounded border border-border bg-surface px-1.5 py-0.5">⌘</kbd>
                <kbd className="rounded border border-border bg-surface px-1.5 py-0.5">K</kbd>
              </div>
            </button>

            <a href="/status" className="hidden items-center gap-2 rounded-full border border-border px-3 py-1 text-xs font-medium text-text-muted hover:border-border-hover hover:text-text sm:flex transition-colors">
              <span aria-hidden className="h-2 w-2 rounded-full bg-accent dot-live" /> 
              Systems normal
            </a>
            
            <button className="relative p-1.5 text-text-muted hover:text-text rounded-full hover:bg-surface-hover transition-colors">
              <Bell size={20} />
              <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-danger"></span>
            </button>

            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                aria-haspopup="menu"
                aria-expanded={profileOpen}
                aria-label={`Account menu for ${name ?? "customer"}`}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface text-sm font-bold text-text hover:border-accent hover:text-accent transition-colors select-none"
              >
                {initial}
              </button>
              {profileOpen && (
                <div role="menu" className="absolute right-0 top-11 z-50 w-60 overflow-hidden rounded-md border border-border bg-surface shadow-2xl">
                  <div className="border-b border-border px-4 py-3">
                    <p className="truncate text-sm font-semibold text-text">{name ?? "Customer"}</p>
                    <p className="truncate text-xs text-text-muted">{email ?? "Signed in"}</p>
                  </div>
                  <div className="p-2">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void signOut()}
                      className="group flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium text-text-muted hover:bg-danger/10 hover:text-danger transition-colors"
                    >
                      <SignOut size={16} className="group-hover:-translate-x-0.5 transition-transform" />
                      Sign out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto outline-none" tabIndex={-1}>
          <GraceBanner />
          <div className="mx-auto max-w-6xl px-4 py-8 md:px-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
