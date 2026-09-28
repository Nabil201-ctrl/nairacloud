"use client";

import { useEffect, useState } from "react";
import { cn } from "@nairacloud/ui";
import Link from "next/link";

interface Heading {
  id: string;
  text: string;
  level: number;
}

export function TableOfContents({ headings }: { headings: Heading[] }) {
  const [activeId, setActiveId] = useState<string>("");

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id);
          }
        });
      },
      { rootMargin: "-100px 0px -66%" }
    );

    headings.forEach((h) => {
      const el = document.getElementById(h.id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [headings]);

  if (headings.length === 0) return null;

  return (
    <nav className="sticky top-24 max-h-[calc(100vh-8rem)] overflow-y-auto" aria-label="Table of contents">
      <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-text-muted mb-3">On this page</p>
      <ul className="space-y-1 text-sm">
        {headings.map((h) => (
          <li key={h.id} className={cn("pl-2", h.level === 3 && "pl-4")}>
            <a
              href={`#${h.id}`}
              className={cn(
                "block px-2 py-1 rounded transition-colors",
                activeId === h.id
                  ? "text-accent bg-accent/10 font-medium"
                  : "text-text-muted hover:text-text hover:bg-surface-hover"
              )}
            >
              {h.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function RelatedDocs({ related, allDocs }: { related: string[] | undefined; allDocs: typeof import("@/lib/docs").DOCS }) {
  if (!related || related.length === 0) return null;

  const relatedDocs = related
    .map((slug) => allDocs.find((d) => d.slug === slug))
    .filter((d): d is NonNullable<typeof d> => d !== undefined);

  if (relatedDocs.length === 0) return null;

  return (
    <nav aria-label="Related documentation" className="mt-12 rounded-lg border border-border bg-surface p-5">
      <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-text-muted mb-3">Related guides</p>
      <ul className="space-y-2">
        {relatedDocs.map((doc) => (
          <li key={doc.slug}>
            <Link
              href={`/docs/${doc.slug}`}
              className="flex items-center gap-2 text-sm text-text-muted hover:text-accent transition-colors"
            >
              <span className="font-mono text-[11px] text-accent">→</span>
              <span className="font-medium text-text">{doc.title}</span>
              <span className="ml-auto text-xs text-text-muted">{doc.description}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function useHeadings(content: React.ReactNode): Heading[] {
  const [headings, setHeadings] = useState<Heading[]>([]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    
    const article = document.querySelector(".docs-body");
    if (!article) return;

    const headingElements = article.querySelectorAll("h2, h3");
    const extracted: Heading[] = [];

    headingElements.forEach((el) => {
      if (!el.id) {
        const id = el.textContent
          ?.toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)/g, "");
        if (id) el.id = id;
      }
      if (el.id) {
        extracted.push({
          id: el.id,
          text: el.textContent || "",
          level: Number(el.tagName[1]),
        });
      }
    });

    setHeadings(extracted);
  }, [content]);

  return headings;
}