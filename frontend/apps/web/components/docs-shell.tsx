"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@nairacloud/ui";
import { DOCS } from "@/lib/docs";
import { List, X } from "@phosphor-icons/react/dist/ssr";
import { Sheet, SheetTrigger, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";

export function DocsShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const current = pathname.replace(/^\/docs\/?/, "") || null;

  const navLinks = [
    { href: "/docs", label: "Docs home", active: current === null },
    ...DOCS.map((d) => ({ href: `/docs/${d.slug}`, label: d.title, active: current === d.slug })),
  ];

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-10 px-4 py-10 md:flex-row md:py-16">
      <Sheet>
        <SheetTrigger asChild>
          <button className="md:hidden flex items-center gap-2 rounded-lg border border-border bg-surface px-4 py-2.5 text-sm font-medium text-text hover:bg-surface-hover">
            <List size={18} /> Documentation
          </button>
        </SheetTrigger>
        <SheetContent className="w-72 p-0" side="left">
          <SheetHeader className="px-4 py-4 border-b border-border">
            <SheetTitle className="text-base">Documentation</SheetTitle>
            <SheetDescription className="text-xs">Browse all guides and references</SheetDescription>
          </SheetHeader>
          <nav aria-label="Documentation" className="p-4 space-y-0.5">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "block rounded-sm px-3 py-2.5 text-sm transition-colors",
                  link.active ? "bg-accent/10 text-accent font-medium" : "text-text-muted hover:bg-surface-hover hover:text-text"
                )}
              >
                {link.label}
              </Link>
            ))}
            <div className="mt-6 rounded-md border border-border bg-surface p-4">
              <p className="text-sm font-semibold">Stuck?</p>
              <p className="mt-1 text-xs leading-relaxed text-text-muted">Support answers on WhatsApp, closed within the day.</p>
              <a href="/dashboard/support" className="press mt-3 inline-block rounded-sm border border-border px-3 py-1.5 text-xs hover:border-border-hover">Open a ticket</a>
            </div>
          </nav>
        </SheetContent>
      </Sheet>

      <nav aria-label="Documentation" className="hidden md:block shrink-0 w-52">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-text-muted">Documentation</p>
        <ul className="mt-4 space-y-0.5">
          {navLinks.map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                className={cn(
                  "block rounded-sm px-2.5 py-2 text-sm transition-colors",
                  link.active ? "bg-surface-hover text-text" : "text-text-muted hover:bg-surface-hover hover:text-text"
                )}
              >
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-8 rounded-md border border-border bg-surface p-4">
          <p className="text-sm font-semibold">Stuck?</p>
          <p className="mt-1 text-xs leading-relaxed text-text-muted">Support answers on WhatsApp, closed within the day.</p>
          <a href="/dashboard/support" className="press mt-3 inline-block rounded-sm border border-border px-3 py-1.5 text-xs hover:border-border-hover">Open a ticket</a>
        </div>
      </nav>
      {children}
    </div>
  );
}