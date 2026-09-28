"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { DOCS } from "@/lib/docs";
import { TableOfContents, RelatedDocs, useHeadings } from "@/components/table-of-contents";

interface DocPageClientProps {
  doc: (typeof DOCS)[number];
  prev: (typeof DOCS)[number] | undefined;
  next: (typeof DOCS)[number] | undefined;
}

export function DocPageClient({ doc, prev, next }: DocPageClientProps) {
  const headings = useHeadings(doc.body);

  return (
    <>
      <article className="min-w-0 flex-1">
        <header className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight">{doc.title}</h1>
          <p className="mt-2 max-w-prose text-sm leading-relaxed text-text-muted">{doc.description}</p>
        </header>
        <div className="docs-body mt-8 max-w-prose text-sm leading-relaxed">{doc.body}</div>
        <RelatedDocs related={doc.related} allDocs={DOCS} />
        <nav aria-label="Document navigation" className="mt-12 flex items-center justify-between gap-4 border-t border-border pt-6">
          {prev ? (
            <Link href={`/docs/${prev.slug}`} className="group flex items-center gap-1.5 text-sm text-text-muted hover:text-text">
              <ArrowLeft size={14} aria-hidden className="transition-transform group-hover:-translate-x-0.5" /> {prev.title}
            </Link>
          ) : <span />}
          {next && (
            <Link href={`/docs/${next.slug}`} className="group ml-auto flex items-center gap-1.5 text-sm text-text-muted hover:text-text">
              {next.title} <ArrowRight size={14} aria-hidden className="transition-transform group-hover:translate-x-0.5" />
            </Link>
          )}
        </nav>
      </article>
      {headings.length > 0 && (
        <aside aria-label="Table of contents" className="hidden lg:block">
          <TableOfContents headings={headings} />
        </aside>
      )}
    </>
  );
}