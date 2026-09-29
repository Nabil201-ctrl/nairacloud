"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { DocsShell } from "@/components/docs-shell";
import { SectionLabel, PageHeader, PageDescription } from "@/components/documentation-elements";
import { TableOfContents, RelatedDocs, useHeadings } from "@/components/table-of-contents";
import { DOCS } from "@/lib/docs";
import { getSectionLabelForSlug } from "@/lib/docs-nav";

interface DocPageClientProps {
  doc: (typeof DOCS)[number];
  prev: (typeof DOCS)[number] | undefined;
  next: (typeof DOCS)[number] | undefined;
}

export function DocPageClient({ doc, prev, next }: DocPageClientProps) {
  const headings = useHeadings(doc.body);
  const sectionLabel = getSectionLabelForSlug(doc.slug) ?? "Documentation";

  return (
    <DocsShell rightRail={headings.length > 0 ? <TableOfContents headings={headings} /> : undefined}>
      <article className="min-w-0">
        <header className="mb-10">
          <SectionLabel>{sectionLabel}</SectionLabel>
          <PageHeader title={doc.title} className="mt-3" />
          <PageDescription description={doc.description} />
        </header>

        <div className="docs-body max-w-prose text-sm leading-relaxed">{doc.body}</div>

        <RelatedDocs related={doc.related} allDocs={DOCS} />

        <nav
          aria-label="Document navigation"
          className="mt-12 flex items-stretch justify-between gap-4 border-t border-border pt-6"
        >
          {prev ? (
            <Link
              href={`/docs/${prev.slug}`}
              className="group flex min-w-0 flex-1 flex-col gap-1 rounded-lg border border-border bg-surface px-4 py-3 transition-colors hover:border-border-hover hover:bg-surface-hover"
            >
              <span className="flex items-center gap-1 text-[11px] uppercase tracking-wider text-text-muted">
                <ArrowLeft size={12} aria-hidden className="transition-transform group-hover:-translate-x-0.5" />
                Previous
              </span>
              <span className="truncate text-sm font-semibold text-text">{prev.title}</span>
            </Link>
          ) : (
            <span className="flex-1" />
          )}
          {next ? (
            <Link
              href={`/docs/${next.slug}`}
              className="group flex min-w-0 flex-1 flex-col items-end gap-1 rounded-lg border border-border bg-surface px-4 py-3 text-right transition-colors hover:border-border-hover hover:bg-surface-hover"
            >
              <span className="flex items-center gap-1 text-[11px] uppercase tracking-wider text-text-muted">
                Next
                <ArrowRight size={12} aria-hidden className="transition-transform group-hover:translate-x-0.5" />
              </span>
              <span className="truncate text-sm font-semibold text-text">{next.title}</span>
            </Link>
          ) : (
            <span className="flex-1" />
          )}
        </nav>
      </article>
    </DocsShell>
  );
}
