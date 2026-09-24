"use client";

import { useState, useEffect } from "react";
import { List, X } from "@phosphor-icons/react";
import { Logo } from "./logo";

const LINKS = [
  { href: "/first-vps", label: "First VPS" },
  { href: "/docs", label: "Docs" },
  { href: "/pricing", label: "Pricing" },
  { href: "/status", label: "Status" },
];

export function SiteNav() {
  const [open, setOpen] = useState(false);

  // Prevent body scroll when mobile menu is open
  useEffect(() => {
    if (open) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-6">
      <nav aria-label="Primary" className="mx-auto flex h-14 max-w-6xl items-center justify-between rounded-2xl border border-border/70 bg-bg/80 px-3 shadow-2xl shadow-black/20 backdrop-blur-xl sm:px-4">
        <Logo />
        
        <div className="hidden md:flex items-center rounded-xl border border-border/60 bg-surface/60 p-1">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} className="rounded-lg px-3 py-1.5 text-[13px] font-medium text-text-muted transition-colors hover:bg-surface-hover hover:text-text">{l.label}</a>
          ))}
        </div>
        
        <div className="hidden md:flex items-center gap-3">
          <a href="/login" className="px-2 text-[13px] font-medium text-text-muted transition-colors hover:text-text">Log in</a>
          <a href="/signup" className="press inline-flex items-center gap-2 rounded-xl bg-accent px-3.5 py-2 text-[13px] font-bold text-accent-fg hover:bg-accent-hover transition-colors"><span className="h-1.5 w-1.5 rounded-full bg-accent-fg/70" />Start deploying</a>
        </div>
        
        <button
          type="button"
          className="flex h-10 w-10 items-center justify-center rounded-md text-text-muted hover:text-text hover:bg-surface md:hidden transition-colors"
          aria-expanded={open}
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X size={20} /> : <List size={20} />}
        </button>
      </nav>

      {/* Mobile Menu Overlay */}
      {open && (
        <div className="fixed inset-x-3 top-[4.75rem] z-40 rounded-2xl border border-border/70 bg-bg/95 shadow-2xl shadow-black/40 backdrop-blur-xl md:hidden overflow-y-auto sm:inset-x-6">
          <div className="flex flex-col p-5">
            <div className="flex flex-col gap-6 text-lg font-medium">
              {LINKS.map((l, i) => (
                <a 
                  key={l.href} 
                  href={l.href} 
                  className="block text-text/90 hover:text-text transition-colors border-b border-border/40 pb-4"
                >
                  {l.label}
                </a>
              ))}
            </div>
            
            <div className="mt-8 flex flex-col gap-4">
              <a href="/login" className="press rounded-xl border border-border/80 px-4 py-4 text-center text-base font-medium hover:bg-surface transition-colors">Log in</a>
              <a href="/signup" className="press rounded-xl bg-accent px-4 py-4 text-center text-base font-bold text-accent-fg hover:bg-accent-hover transition-colors">Start deploying</a>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
