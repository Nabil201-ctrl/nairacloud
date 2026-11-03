"use client"

import * as React from "react"
import Link from "next/link"

import { cn } from "@/lib/utils"
import { DOCS, type DocSection } from "@/lib/docs"
import { getSectionLabelForSlug } from "@/lib/docs-nav"
import { Icon } from "@/components/shared/icon"
import { DocsShell } from "@/components/marketing/docs-shell"

type Heading = { id: string; text: string; level: number }

function useHeadings(contentKey: string): Heading[] {
  const [headings, setHeadings] = React.useState<Heading[]>([])

  React.useEffect(() => {
    const article = document.querySelector(".docs-body")
    if (!article) return

    const elements = article.querySelectorAll("h2, h3")
    const extracted: Heading[] = []

    elements.forEach((element) => {
      if (!element.id) {
        const id = element.textContent
          ?.toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)/g, "")
        if (id) element.id = id
      }
      if (element.id) {
        extracted.push({
          id: element.id,
          text: element.textContent ?? "",
          level: Number(element.tagName[1]),
        })
      }
    })

    setHeadings(extracted)
  }, [contentKey])

  return headings
}

function TableOfContents({ headings }: { headings: Heading[] }) {
  const [activeId, setActiveId] = React.useState("")

  React.useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActiveId(entry.target.id)
        })
      },
      { rootMargin: "-100px 0px -66%" },
    )

    headings.forEach((heading) => {
      const element = document.getElementById(heading.id)
      if (element) observer.observe(element)
    })

    return () => observer.disconnect()
  }, [headings])

  if (headings.length === 0) return null

  return (
    <nav aria-label="On this page">
      <p className="mb-4 font-mono text-xs tracking-eyebrow text-muted-foreground uppercase">On this page</p>
      <ul className="flex flex-col gap-1 border-l border-border/70 text-sm">
        {headings.map((heading) => {
          const active = activeId === heading.id || (!activeId && headings[0]?.id === heading.id)
          return (
            <li key={heading.id} className={cn(heading.level === 3 && "pl-3")}>
              <a
                href={`#${heading.id}`}
                className={cn(
                  "-ml-px block border-l py-1 pl-4 transition-colors",
                  active
                    ? "border-brand-ink font-medium text-foreground"
                    : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
                )}
              >
                {heading.text}
              </a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

function RelatedDocs({ related }: { related: string[] | undefined }) {
  if (!related || related.length === 0) return null

  const relatedDocs = related
    .map((slug) => DOCS.find((doc) => doc.slug === slug))
    .filter((doc): doc is DocSection => doc !== undefined)

  if (relatedDocs.length === 0) return null

  return (
    <nav aria-label="Related documentation" className="mt-12 rounded-2xl border border-border/70 bg-card p-5">
      <p className="mb-3 font-mono text-[10px] font-medium tracking-eyebrow text-muted-foreground uppercase">
        Related guides
      </p>
      <ul className="flex flex-col gap-2">
        {relatedDocs.map((doc) => (
          <li key={doc.slug}>
            <Link
              href={`/docs/${doc.slug}`}
              className="group flex flex-col gap-0.5 rounded-md px-1 py-1.5 transition-colors hover:bg-muted sm:flex-row sm:items-center sm:gap-3"
            >
              <span className="text-sm font-medium text-foreground group-hover:text-brand-ink">{doc.title}</span>
              <span className="text-xs text-muted-foreground sm:truncate">{doc.description}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

export function DocPageClient({ doc, prev, next }: { doc: DocSection; prev?: DocSection; next?: DocSection }) {
  const headings = useHeadings(doc.slug)
  const sectionLabel = getSectionLabelForSlug(doc.slug) ?? "Learn"
  const [copied, setCopied] = React.useState(false)

  const handleCopyLink = () => {
    void navigator.clipboard.writeText(window.location.href)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <DocsShell rightRail={headings.length > 0 ? <TableOfContents headings={headings} /> : undefined}>
      <article className="min-w-0">
        <header className="mb-8">
          <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground">
            <span>{sectionLabel}</span>
            <Icon name="chevron-right" size="xs" />
            <span className="text-foreground">{doc.title}</span>
          </nav>

          <h1 className="font-heading text-title font-medium text-balance">{doc.title}</h1>

          <p className="mt-4 max-w-2xl text-lead leading-relaxed text-pretty text-muted-foreground">{doc.description}</p>

          <div className="mt-5 flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-border hover:bg-muted hover:text-foreground"
              title="Copy page link"
            >
              <Icon name={copied ? "check" : "copy"} size="xs" className={copied ? "text-success" : undefined} />
              <span>{copied ? "Copied" : "Copy link"}</span>
            </button>
          </div>
        </header>

        <div className="docs-body text-[15px] leading-relaxed text-muted-foreground">{doc.body}</div>

        <RelatedDocs related={doc.related} />

        <nav
          aria-label="Document navigation"
          className="mt-12 flex items-stretch justify-between gap-4 border-t border-border/70 pt-6"
        >
          {prev ? (
            <Link
              href={`/docs/${prev.slug}`}
              className="group flex min-w-0 flex-1 flex-col gap-1 rounded-2xl border border-border/70 bg-card px-4 py-3.5 transition-colors hover:border-border hover:bg-muted/40"
            >
              <span className="flex items-center gap-1 font-mono text-[10px] font-medium tracking-eyebrow text-muted-foreground uppercase">
                <Icon name="arrow-left" size="xs" className="transition-transform group-hover:-translate-x-0.5" />
                Previous
              </span>
              <span className="truncate text-sm font-medium text-foreground">{prev.title}</span>
            </Link>
          ) : (
            <span className="flex-1" />
          )}
          {next ? (
            <Link
              href={`/docs/${next.slug}`}
              className="group flex min-w-0 flex-1 flex-col items-end gap-1 rounded-2xl border border-border/70 bg-card px-4 py-3.5 text-right transition-colors hover:border-border hover:bg-muted/40"
            >
              <span className="flex items-center gap-1 font-mono text-[10px] font-medium tracking-eyebrow text-muted-foreground uppercase">
                Next
                <Icon name="arrow-right" size="xs" className="transition-transform group-hover:translate-x-0.5" />
              </span>
              <span className="truncate text-sm font-medium text-foreground">{next.title}</span>
            </Link>
          ) : (
            <span className="flex-1" />
          )}
        </nav>
      </article>
    </DocsShell>
  )
}
