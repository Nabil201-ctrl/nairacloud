"use client";

import { usePathname } from "next/navigation";
import { Basket, ChartBar, ClockCounterClockwise, Cloud, CreditCard, GearSix, House, SquaresFour, ShieldWarning, Stack, Users, WarningOctagon, ArrowSquareOut, Robot } from "@phosphor-icons/react";
import Image from "next/image";
import { cn } from "@nairacloud/ui";

type Item = { href: string; label: string; icon: any };
type NavGroup = { group: string; items: Item[] };

const NAV_GROUPS: NavGroup[] = [
  {
    group: "Overview",
    items: [
      { href: "/", label: "Dashboard", icon: House },
    ]
  },
  {
    group: "Infrastructure",
    items: [
      { href: "/nodes", label: "Nodes", icon: SquaresFour },
      { href: "/instances", label: "Instances", icon: Cloud },
      { href: "/plans", label: "Plans", icon: Stack },
    ]
  },
  {
    group: "Business",
    items: [
      { href: "/customers", label: "Customers", icon: Users },
      { href: "/payments", label: "Payments", icon: CreditCard },
      { href: "/transactions", label: "Ledger", icon: Basket },
    ]
  },
  {
    group: "System & SecOps",
    items: [
      { href: "/usage", label: "Usage Metrics", icon: ChartBar },
      { href: "/incidents", label: "Incidents", icon: WarningOctagon },
      { href: "/abuse", label: "Abuse Queue", icon: ShieldWarning },
      { href: "/audit-logs", label: "Audit Logs", icon: ClockCounterClockwise },
      { href: "/settings", label: "Settings", icon: GearSix },
    ]
  }
];

const WEB_URL = (process.env.NEXT_PUBLIC_WEB_URL ?? "http://localhost:3001").replace(/\/$/, "");

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  let title = "Admin";
  if (pathname === "/") title = "Command Center";
  else {
    for (const g of NAV_GROUPS) {
      const match = g.items.find(i => pathname.startsWith(i.href) && i.href !== "/");
      if (match) title = match.label;
    }
  }

  return (
    <div className="h-dvh md:flex bg-bg text-text overflow-hidden">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-border/40 bg-[linear-gradient(180deg,var(--surface)_0%,var(--bg)_100%)] md:flex shadow-[4px_0_24px_rgba(0,0,0,0.2)] z-10 relative">
        <div className="flex h-16 items-center justify-between px-5 border-b border-border/40">
          <a href="/" className="flex items-center gap-2.5 transition-opacity hover:opacity-85" aria-label="NairaCloud admin home">
            <Image
              src="/logo.png"
              alt="NairaCloud"
              width={30}
              height={30}
              priority
              className="h-7 w-7 object-contain shrink-0"
            />
            <span className="text-[15px] font-bold tracking-tight uppercase">Control Plane</span>
          </a>
        </div>
        
        <nav aria-label="Admin" className="flex-1 space-y-6 overflow-y-auto px-4 py-6 scrollbar-none">
          {NAV_GROUPS.map((group) => (
            <div key={group.group}>
              <h3 className="mb-2 px-2 font-mono text-[10px] font-bold uppercase tracking-wider text-text-muted/60">{group.group}</h3>
              <div className="space-y-1">
                {group.items.map((it) => {
                  const active = it.href === "/" ? pathname === "/" : pathname.startsWith(it.href);
                  return (
                    <a 
                      key={it.label} 
                      href={it.href} 
                      aria-current={active ? "page" : undefined} 
                      className={cn(
                        "group flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-200", 
                        active 
                          ? "bg-surface border border-border/60 text-text shadow-sm" 
                          : "text-text-muted border border-transparent hover:bg-surface-hover/50 hover:text-text"
                      )}
                    >
                      <it.icon 
                        weight={active ? "fill" : "regular"}
                        size={18} 
                        className={cn("transition-colors", active ? "text-accent" : "text-text-muted group-hover:text-text")}
                        aria-hidden 
                      />
                      <span>{it.label}</span>
                      {active && (
                        <div className="ml-auto h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_8px_rgba(0,217,160,0.8)]" />
                      )}
                    </a>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-border/40 p-4 bg-surface/20">
          <div className="mb-4 flex items-center gap-3 px-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-surface border border-border/60">
              <Robot weight="fill" size={16} className="text-text-muted" />
            </div>
            <div className="flex flex-col">
              <span className="text-xs font-bold text-text">Root Admin</span>
              <span className="text-[10px] font-mono text-accent">SECLEVEL 9</span>
            </div>
          </div>
          <a href={WEB_URL} className="flex items-center justify-center gap-2 rounded-md border border-border/60 bg-surface/30 py-2 text-xs font-semibold text-text-muted transition-colors hover:bg-surface hover:text-text">
            <ArrowSquareOut size={14} aria-hidden />
            CLIENT PORTAL
          </a>
        </div>
      </aside>

      <div className="min-w-0 flex-1 flex flex-col relative">
        {/* Topbar */}
        <header className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-border/40 bg-bg/70 px-6 backdrop-blur-xl supports-[backdrop-filter]:bg-bg/40">
          <div className="flex items-center gap-4">
            <div className="flex items-center justify-center rounded-sm bg-danger/10 border border-danger/20 px-2.5 py-1">
              <span className="font-mono text-[10px] font-bold tracking-widest text-danger shadow-[0_0_10px_rgba(255,51,102,0.1)]">GODMODE</span>
            </div>
            <div className="h-4 w-px bg-border/60" />
            <h1 className="text-sm font-bold text-text">{title}</h1>
          </div>
          <div className="hidden items-center gap-3 sm:flex">
            <div className="flex items-center gap-2 rounded-full border border-border/60 bg-surface/30 px-3 py-1 font-mono text-[11px] font-bold text-text-muted">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-accent opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-accent"></span>
              </span>
              SYSTEM NOMINAL
            </div>
          </div>
        </header>

        {/* Mobile nav: horizontal scroll row */}
        <nav aria-label="Admin Mobile" className="flex gap-2 overflow-x-auto border-b border-border/40 bg-surface/40 px-4 py-3 md:hidden scrollbar-none">
          {NAV_GROUPS.flatMap(g => g.items).map((it) => {
            const active = it.href === "/" ? pathname === "/" : pathname.startsWith(it.href);
            return (
              <a 
                key={it.label} 
                href={it.href} 
                aria-current={active ? "page" : undefined} 
                className={cn(
                  "shrink-0 flex items-center gap-2 rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors border", 
                  active ? "bg-surface border-border/60 text-text shadow-sm" : "border-transparent text-text-muted hover:bg-surface-hover hover:text-text"
                )}
              >
                <it.icon weight={active ? "fill" : "regular"} size={16} className={active ? "text-accent" : "text-text-muted"} />
                {it.label}
              </a>
            );
          })}
        </nav>

        <main id="main" className="mx-auto w-full max-w-7xl min-h-0 flex-1 overflow-y-auto px-4 py-8 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}