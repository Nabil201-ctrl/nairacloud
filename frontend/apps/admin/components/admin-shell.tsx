"use client";

import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import {
  Basket,
  ChartBar,
  ClockCounterClockwise,
  Cloud,
  CreditCard,
  GearSix,
  House,
  SquaresFour,
  ShieldWarning,
  Stack,
  Users,
  WarningOctagon,
  ArrowSquareOut,
  Robot,
  X,
  CaretLeft,
  CaretRight
} from "@phosphor-icons/react";
import Image from "next/image";
import { cn } from "@nairacloud/ui";
import { GroqAgent } from "./groq-chat";

type Item = { href: string; label: string; icon: any };
type NavGroup = { group: string; items: Item[] };

const NAV_GROUPS = [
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileMenuOpen]);

  let title = "Admin";
  let groupTitle = "Control Plane";
  if (pathname === "/") {
    title = "Command Center";
    groupTitle = "Overview";
  } else {
    for (const g of NAV_GROUPS) {
      const match = g.items.find(i => pathname.startsWith(i.href) && i.href !== "/");
      if (match) {
        title = match.label;
        groupTitle = g.group;
        break;
      }
    }
  }

  const isNodesPage = pathname.startsWith("/nodes");

  const navContent = (isMobile = false) => (
    <nav aria-label="Admin Navigation" className="flex-1 space-y-6 overflow-y-auto px-4 py-6 scrollbar-none">
      {NAV_GROUPS.map((group) => (
        <div key={group.group}>
          {(!collapsed || isMobile) && (
            <h3 className="mb-2 px-2 font-mono text-[10px] font-bold uppercase tracking-wider text-text-muted/60">{group.group}</h3>
          )}
          {collapsed && !isMobile && <div className="my-2 border-t border-border/30" />}
          <div className="space-y-1">
            {group.items.map((it) => {
              const active = it.href === "/" ? pathname === "/" : pathname.startsWith(it.href);
              return (
                <a
                  key={it.label}
                  href={it.href}
                  aria-current={active ? "page" : undefined}
                  title={collapsed && !isMobile ? it.label : undefined}
                  className={cn(
                    "group flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-200",
                    active
                      ? "bg-surface border border-border/60 text-text shadow-sm"
                      : "text-text-muted border border-transparent hover:bg-surface-hover/50 hover:text-text",
                    collapsed && !isMobile && "justify-center px-0"
                  )}
                >
                  <it.icon
                    weight={active ? "fill" : "regular"}
                    size={20}
                    className={cn("shrink-0 transition-colors", active ? "text-accent" : "text-text-muted group-hover:text-text")}
                    aria-hidden
                  />
                  {(!collapsed || isMobile) && (
                    <>
                      <span className="truncate">{it.label}</span>
                      {active && (
                        <div className="ml-auto h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_8px_rgba(0,217,160,0.8)]" />
                      )}
                    </>
                  )}
                </a>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  const footerContent = (isMobile = false) => (
    <div className="border-t border-border/40 p-4 bg-surface/20">
      {(!collapsed || isMobile) ? (
        <>
          <div className="mb-4 flex items-center gap-3 px-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface border border-border/60">
              <span className="text-[12px] font-bold text-accent">RA</span>
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-xs font-bold text-text truncate">Root Admin</span>
              <span className="text-[10px] font-mono text-accent">SECLEVEL 9</span>
            </div>
          </div>
          <a
            href={WEB_URL}
            className="flex items-center justify-center gap-2 rounded-md border border-border/60 bg-surface/30 py-2 text-xs font-semibold text-text-muted transition-colors hover:bg-surface hover:text-text"
          >
            <span>CLIENT PORTAL</span>
          </a>
        </>
      ) : (
        <a
          href={WEB_URL}
          title="Client Portal"
          className="flex items-center justify-center rounded-md border border-border/60 bg-surface/30 p-2 text-text-muted transition-colors hover:bg-surface hover:text-text"
        >
          <span>CP</span>
        </a>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen w-full bg-bg text-text antialiased">
      {/* Mobile Sidebar Drawer Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm transition-opacity md:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Mobile Sidebar Drawer Panel */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-border/40 bg-surface shadow-2xl transition-transform duration-300 ease-in-out md:hidden",
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex h-16 items-center justify-between px-5 border-b border-border/40">
          <a href="/" className="flex items-center gap-2.5" aria-label="NairaCloud admin home">
            <span className="text-[15px] font-bold tracking-tight uppercase">Control Plane</span>
          </a>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close menu"
            className="press rounded-md border border-border/60 p-1.5 text-text-muted hover:bg-surface-hover hover:text-text"
          >
            <span>×</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-none">
          {navContent(true)}
          <div className="border-t border-border/40 p-4 bg-surface/20">
            <div className="mb-4 flex items-center gap-3 px-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface border border-border/60">
                <span className="text-[12px] font-bold text-accent">RA</span>
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-xs font-bold text-text truncate">Root Admin</span>
                <span className="text-[10px] font-mono text-accent">SECLEVEL 9</span>
              </div>
            </div>
            <a
              href={WEB_URL}
              className="flex items-center justify-center gap-2 rounded-md border border-border/60 bg-surface/30 py-2 text-xs font-semibold text-text-muted transition-colors hover:bg-surface hover:text-text"
            >
              CLIENT PORTAL
            </a>
          </div>
        </div>
      </aside>

      {/* Desktop Sidebar - single sidebar, full height, scrollable */}
      <aside
        className={cn(
          "hidden shrink-0 flex-col border-r border-border/40 bg-[linear-gradient(180deg,var(--surface)_0%,var(--bg)_100%)] md:flex shadow-[4px_0_24px_rgba(0,0,0,0.2)] z-20 transition-all duration-300 h-screen sticky top-0",
          collapsed ? "w-20" : "w-64"
        )}
      >
        <div className="flex h-16 items-center justify-between px-4 border-b border-border/40">
          <a href="/" className="flex items-center gap-2.5 overflow-hidden transition-opacity hover:opacity-85" aria-label="NairaCloud admin home">
            <span className="text-[15px] font-bold tracking-tight uppercase whitespace-nowrap">Control Plane</span>
          </a>
          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="press rounded-md border border-border/60 p-1 text-text-muted hover:bg-surface-hover hover:text-text"
          >
            {collapsed ? ( <span>›</span> ) : ( <span>‹</span> )}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-none">
          {navContent(false)}
          <div className="border-t border-border/40 p-4 bg-surface/20">
            <div className="mb-4 flex items-center gap-3 px-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface border border-border/60">
                <span className="text-[12px] font-bold text-accent">RA</span>
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-xs font-bold text-text truncate">Root Admin</span>
                <span className="text-[10px] font-mono text-accent">SECLEVEL 9</span>
              </div>
            </div>
            <a
              href={WEB_URL}
              className="flex items-center justify-center gap-2 rounded-md border border-border/60 bg-surface/30 py-2 text-xs font-semibold text-text-muted transition-colors hover:bg-surface hover:text-text"
            >
              CLIENT PORTAL
            </a>
          </div>
        </div>
      </aside>

      {/* Main Container - no topbar */}
      <div className="min-w-0 flex-1 flex flex-col min-h-screen relative">
        <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 sm:py-8 min-w-0 overflow-y-auto">
          {children}
        </main>

        {/* Groq Chat - only on nodes pages */}
        {isNodesPage && <GroqAgent />}
      </div>
    </div>
  );
}
