"use client";

import { useState } from "react";
import { MagnifyingGlass, ArrowRight } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { DocsShell } from "@/components/docs-shell";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { DOCS } from "@/lib/docs";

export default function DocsIndexPage() {
  const [query, setQuery] = useState("");

  const filteredDocs = DOCS.filter((doc) => {
    const searchable = `${doc.title} ${doc.description}`.toLowerCase();
    return searchable.includes(query.toLowerCase());
  });

  return (
    <>
      <SiteNav />
      <DocsShell>
        <article className="min-w-0 flex-1">
          <header className="mb-8">
            <h1 className="text-3xl font-bold tracking-tight">Documentation</h1>
            <p className="mt-2 max-w-prose text-sm leading-relaxed text-text-muted">
              Simple guides for renting a cloud server, connecting over SSH, and managing billing - each one with a practical walk-through you can do right now.
            </p>
          </header>
          
          <div className="mb-8">
            <label htmlFor="docs-search" className="sr-only">Search documentation</label>
            <div className="relative max-w-xl">
              <MagnifyingGlass className="absolute left-3 top-1/2 -translate-y-1/2 size-5 text-text-muted" aria-hidden="true" />
              <input
                id="docs-search"
                type="search"
                placeholder='Search docs... (try "SSH", "billing", "API")'
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full rounded-lg border border-border bg-surface pl-10 pr-4 py-3 text-sm text-text placeholder:text-text-muted focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
                autoFocus
              />
            </div>
            {query && (
              <p className="mt-2 text-sm text-text-muted">
                Showing {filteredDocs.length} of {DOCS.length} guides for "{query}"
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {filteredDocs.length === 0 ? (
              <div className="col-span-2 text-center py-12 text-text-muted">
                <p>No guides match "{query}". Try a different search term.</p>
              </div>
            ) : (
              filteredDocs.map((d) => (
                <Link
                  key={d.slug}
                  href={`/docs/${d.slug}`}
                  className="group rounded-md border border-border bg-surface p-5 transition-colors hover:border-border-hover hover:bg-surface-hover"
                >
                  <p className="flex items-center justify-between text-sm font-semibold">
                    {d.title}
                    <ArrowRight size={14} aria-hidden className="text-text-muted transition-transform group-hover:translate-x-0.5" />
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-text-muted">{d.description}</p>
                </Link>
              ))
            )}
          </div>

          {query === "" && (
            <div className="mt-10 rounded-lg border border-border bg-surface p-5">
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-accent mb-3">New to NairaCloud?</p>
              <p className="text-sm leading-relaxed text-text-muted">
                Start with the <Link href="/first-vps" className="font-semibold text-accent underline-offset-2 hover:underline">Your First VPS</Link> guide - a friendly walkthrough from signup to a live website.
              </p>
            </div>
          )}
        </article>
      </DocsShell>
      <SiteFooter />
    </>
  );
}