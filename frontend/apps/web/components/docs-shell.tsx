"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@nairacloud/ui";
import { DOCS } from "@/lib/docs";

export function DocsShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const current = pathname.replace(/^\/docs\/?/, "") || null;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-10 md:flex-row md:py-16">
      <nav aria-label="Documentation" className="w-full shrink-0 md:w-60">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-text-muted">Documentation</p>
        <ul className="mt-4 space-y-0.5">
          <li>
            <Link href="/docs" className={cn("block rounded-sm px-2.5 py-2 text-sm transition-colors", current === null ? "bg-surface-hover text-text" : "text-text-muted hover:bg-surface-hover hover:text-text")}>
              Docs home
            </Link>
          </li>
          {DOCS.map((d) => (
            <li key={d.slug}>
              <Link href={`/docs/${d.slug}`} className={cn("block rounded-sm px-2.5 py-2 text-sm transition-colors", current === d.slug ? "bg-surface-hover text-text" : "text-text-muted hover:bg-surface-hover hover:text-text")}>
                {d.title}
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