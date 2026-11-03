"use client"

import * as React from "react"
import Link from "next/link"

import { getDocNavSections } from "@/lib/docs-nav"
import { Eyebrow } from "@/components/shared/eyebrow"
import { Icon } from "@/components/shared/icon"

const sections = getDocNavSections()

export function DocsIndex() {
  const [query, setQuery] = React.useState("")

  const filteredSections = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return sections
    return sections
      .map((section) => ({
        ...section,
        items: section.items.filter(
          (item) =>
            item.title.toLowerCase().includes(q) ||
            item.description.toLowerCase().includes(q) ||
            section.label.toLowerCase().includes(q),
        ),
      }))
      .filter((section) => section.items.length > 0)
  }, [query])

  const totalMatches = filteredSections.reduce((n, section) => n + section.items.length, 0)

  return (
    <article className="min-w-0">
      <div className="mb-10">
        <Eyebrow>Documentation</Eyebrow>
        <h1 className="mt-4 font-heading text-heading font-medium text-balance">Build on NairaCloud</h1>
        <p className="mt-4 max-w-2xl text-lead text-pretty text-muted-foreground">
          Guides for renting a cloud server, hosting websites over HTTPS, connecting over SSH, managing billing,
          and scripting your fleet — each with a practical walk-through you can do right now.
        </p>
      </div>

      <div className="mb-10">
        <label htmlFor="docs-search" className="sr-only">
          Search documentation
        </label>
        <div className="relative max-w-xl">
          <Icon
            name="search"
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
          />
          <input
            id="docs-search"
            type="search"
            placeholder='Search docs… try "SSH", "billing", or "API"'
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="w-full rounded-full border border-border/70 bg-card py-3 pr-4 pl-10 text-sm text-foreground placeholder:text-muted-foreground focus:border-brand-ink focus:outline-none focus:ring-1 focus:ring-brand-ink"
          />
        </div>
        {query ? (
          <p className="mt-2 text-sm text-muted-foreground">
            Showing {totalMatches} guide{totalMatches === 1 ? "" : "s"} for &ldquo;{query}&rdquo;
          </p>
        ) : null}
      </div>

      {filteredSections.length === 0 ? (
        <div className="rounded-2xl border border-border/70 bg-card px-6 py-12 text-center text-muted-foreground">
          <p>No guides match &ldquo;{query}&rdquo;. Try a different search term.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-10">
          {filteredSections.map((section) => (
            <section key={section.label} aria-labelledby={`section-${section.label}`}>
              <h2
                id={`section-${section.label}`}
                className="mb-4 font-mono text-[11px] font-medium tracking-eyebrow text-muted-foreground uppercase"
              >
                {section.label}
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {section.items.map((item) => (
                  <Link
                    key={item.slug}
                    href={`/docs/${item.slug}`}
                    className="group rounded-2xl border border-border/70 bg-card p-5 transition-colors hover:border-border hover:bg-muted/40"
                  >
                    <p className="flex items-center justify-between gap-3 text-sm font-medium text-foreground">
                      <span>{item.title}</span>
                      <Icon
                        name="arrow-right"
                        size="xs"
                        className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-brand-ink"
                      />
                    </p>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.description}</p>
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {!query ? (
        <div className="mt-12 rounded-2xl border border-border/70 bg-card p-6">
          <Eyebrow>New to NairaCloud?</Eyebrow>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Start with{" "}
            <Link href="/docs/getting-started" className="font-medium text-foreground underline-offset-2 hover:underline">
              Getting started
            </Link>{" "}
            or the friendlier{" "}
            <Link href="/docs/get-set-up" className="font-medium text-foreground underline-offset-2 hover:underline">
              Get set up
            </Link>{" "}
            walkthrough — signup to a live website.
          </p>
        </div>
      ) : null}
    </article>
  )
}
