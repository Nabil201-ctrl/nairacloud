"use client";

import { usePathname } from "next/navigation";
import { Basket, ChartBar, ClockCounterClockwise, Cloud, CreditCard, GearSix, House, SquaresFour, ShieldWarning, Stack, Users, WarningOctagon, ArrowSquareOut } from "@phosphor-icons/react";
import { cn } from "@nairacloud/ui";

import type { Icon } from "@phosphor-icons/react";

type Item = { href: string; label: string; icon: typeof House };

const NAV: Item[] = [
  { href: "/", label: "Overview", icon: House },
  { href: "/nodes", label: "Nodes", icon: SquaresFour },
  { href: "/instances", label: "Instances", icon: Cloud },
  { href: "/customers", label: "Customers", icon: Users },
  { href: "/plans", label: "Plans", icon: Stack },
  { href: "/payments", label: "Payments", icon: CreditCard },
  { href: "/transactions", label: "Transactions", icon: Basket },
  { href: "/usage", label: "Usage", icon: ChartBar },
  { href: "/incidents", label: "Incidents", icon: WarningOctagon },
  { href: "/abuse", label: "Abuse Queue", icon: ShieldWarning },
  { href: "/audit-logs", label: "Audit Logs", icon: ClockCounterClockwise },
  { href: "/settings", label: "Settings", icon: GearSix },
];

const WEB_URL = (process.env.NEXT_PUBLIC_WEB_URL ?? "http://localhost:3001").replace(/\/$/, "");

const TITLES: Record<string, string> = {
  "/": "Overview",
  "/nodes": "Nodes",
  "/instances": "Instances",
  "/customers": "Customers",
  "/plans": "Plans",
  "/payments": "Payments",
  "/transactions": "Transactions",
  "/usage": "Usage",
  "/incidents": "Incidents",
  "/abuse": "Abuse Queue",
  "/audit-logs": "Audit Logs",
  "/settings": "Settings",
};

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const title = TITLES[pathname] ?? (pathname.startsWith("/nodes/") ? "Node" : pathname.startsWith("/instances/") ? "Instance" : pathname.startsWith("/customers/") ? "Customer" : "Admin");

  return (
    <div className="min-h-[100dvh] md:flex">
      {/* Desktop sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-border bg-surface/60 md:flex">
        <a href="/" className="flex h-16 items-center gap-2.5 px-4" aria-label="NairaCloud admin home">
          <span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-md bg-accent text-lg font-black text-accent-fg">N</span>
          <span className="text-[15px] font-bold tracking-tight">Control plane</span>
        </a>
        <nav aria-label="Admin" className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4">
          {NAV.map((it) => {
            const active = it.href === "/" ? pathname === "/" : pathname.startsWith(it.href);
            return (
              <a key={it.label} href={it.href} aria-current={active ? "page" : undefined} className={cn("flex w-full items-center gap-2.5 rounded-sm px-2.5 py-2 text-sm transition-colors", active ? "bg-surface-hover text-text" : "text-text-muted hover:bg-surface-hover hover:text-text")}>
                <it.icon size={18} aria-hidden />
                <span>{it.label}</span>
              </a>
            );
          })}
        </nav>
        <div className="border-t border-border p-4">
          <a href={WEB_URL} className="flex items-center gap-1.5 text-xs text-text-muted hover:text-text">
            <ArrowSquareOut size={14} aria-hidden />
            View customer site
          </a>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* Topbar */}
        <header className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-border/70 bg-bg/80 px-4 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <span className="rounded-sm bg-danger px-2 py-0.5 font-mono text-[11px] font-bold tracking-wider text-bg">ADMIN</span>
            <p className="font-semibold">{title}</p>
          </div>
          <span className="hidden items-center gap-2 font-mono text-xs text-text-muted sm:flex">
            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-accent" />
            ops@nairacloud.com
          </span>
        </header>

        {/* Mobile nav: horizontal scroll row */}
        <nav aria-label="Admin" className="flex gap-1 overflow-x-auto border-b border-border bg-surface/60 px-3 py-2 md:hidden">
          {NAV.map((it) => (
            <a key={it.label} href={it.href} aria-current={it.href === pathname ? "page" : undefined} className={cn("shrink-0 rounded-sm px-3 py-2 text-sm", it.href === pathname ? "bg-surface-hover text-text" : "text-text-muted")}>{it.label}</a>
          ))}
        </nav>

        <main id="main" className="mx-auto max-w-6xl px-4 py-8">{children}</main>
      </div>
    </div>
  );
}