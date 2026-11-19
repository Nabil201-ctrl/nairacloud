"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, List, X } from "@phosphor-icons/react/dist/ssr";
import { cn } from "@nairacloud/ui";
import { Logo } from "./logo";
import { MarketingAuthActions } from "@/components/marketing/auth-actions";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { useViewer } from "@/features/auth/session";
import { LOGIN_URL, SIGNUP_URL } from "@/lib/site";

const LINKS = [
  { href: "/pricing", label: "Pricing" },
  { href: "/docs", label: "Docs" },
  { href: "/status", label: "Status" },
];

export function SiteNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { data: viewer } = useViewer();
  const onDocs = pathname === "/docs" || pathname.startsWith("/docs/");

  useEffect(() => {
    if (onDocs) return;
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [onDocs]);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const closeOnDesktop = () => {
      if (window.innerWidth >= 768) setOpen(false);
    };

    window.addEventListener("keydown", closeOnEscape);
    window.addEventListener("resize", closeOnDesktop);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("resize", closeOnDesktop);
    };
  }, [open]);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // DocsShell owns its header — skip the marketing nav there.
  if (onDocs) return null;

  const solid = scrolled || open;

  return (
    <header
      className={cn(
        "sticky top-0 z-50 border-b transition-[background-color,border-color] duration-200",
        solid ? "border-border bg-bg/80 backdrop-blur-xl" : "border-transparent bg-transparent"
      )}
    >
      <nav aria-label="Primary" className="mx-auto flex h-16 w-full max-w-[1320px] items-center justify-between px-5 sm:px-8 lg:px-10">
        <div className="flex items-center gap-10">
          <Logo size="sm" textClassName="text-[15px] font-semibold" />
          <ul className="hidden items-center gap-1 md:flex">
            {LINKS.map((l) => {
              const active = pathname === l.href || pathname.startsWith(`${l.href}/`);
              return (
                <li key={l.href}>
                  <a
                    href={l.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "rounded-md px-3 py-2 text-[14px] transition-colors hover:text-text",
                      active ? "text-text" : "text-text-secondary"
                    )}
                  >
                    {l.label}
                  </a>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="hidden items-center gap-3 md:flex">
          <ThemeToggle />
          <MarketingAuthActions />
        </div>

        <div className="flex items-center gap-1 md:hidden">
        <ThemeToggle />
        <button
          type="button"
          className="-mr-2 flex h-11 w-11 items-center justify-center rounded-md text-text-secondary transition-colors hover:text-text md:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X size={20} /> : <List size={20} />}
        </button>
        </div>
      </nav>

      {open && (
        <div
          id="mobile-menu"
          className="absolute inset-x-0 top-full z-[60] max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain border-t border-border bg-bg shadow-xl md:hidden"
        >
          <ul className="flex flex-col px-5 pt-4">
            {LINKS.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="flex items-center justify-between border-b border-border-subtle py-4 text-lg text-text"
                  onClick={() => setOpen(false)}
                >
                  {l.label}
                  <ArrowRight className="h-4 w-4 text-text-muted" />
                </Link>
              </li>
            ))}
          </ul>
          <div className="flex flex-col gap-2 px-5 pt-8" onClick={() => setOpen(false)}>
            {viewer ? (
              <Link
                href="/dashboard"
                onClick={() => setOpen(false)}
                className="flex h-11 items-center justify-center rounded-full bg-accent px-6 text-sm font-medium text-black"
              >
                Dashboard
              </Link>
            ) : (
              <>
                <Link
                  href={LOGIN_URL}
                  onClick={() => setOpen(false)}
                  className="flex h-11 items-center justify-center rounded-full border border-border px-6 text-sm font-medium text-text"
                >
                  Login
                </Link>
                <Link
                  href={SIGNUP_URL}
                  onClick={() => setOpen(false)}
                  className="flex h-11 items-center justify-center rounded-full bg-accent px-6 text-sm font-medium text-black"
                >
                  Sign up
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
