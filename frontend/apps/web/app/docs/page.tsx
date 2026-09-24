import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { DocsShell } from "@/components/docs-shell";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { DOCS } from "@/lib/docs";

export const metadata: Metadata = {
  title: "Documentation",
  description: "Guides for NairaCloud — deploy, SSH, networking, billing, and the API.",
  alternates: { canonical: "/docs" },
};

export default function DocsIndexPage() {
  return (
    <>
      <SiteNav />
      <DocsShell>
        <article className="min-w-0 flex-1">
          <h1 className="text-3xl font-bold tracking-tight">Documentation</h1>
          <p className="mt-2 max-w-prose text-sm leading-relaxed text-text-muted">Simple guides for renting a cloud server, connecting over SSH, and managing billing — each one with a practical walk-through you can do right now.</p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {DOCS.map((d) => (
              <Link key={d.slug} href={`/docs/${d.slug}`} className="group rounded-md border border-border bg-surface p-5 transition-colors hover:border-border-hover hover:bg-surface-hover">
                <p className="flex items-center justify-between text-sm font-semibold">{d.title}<ArrowRight size={14} aria-hidden className="text-text-muted transition-transform group-hover:translate-x-0.5" /></p>
                <p className="mt-2 text-sm leading-relaxed text-text-muted">{d.description}</p>
              </Link>
            ))}
          </div>
        </article>
      </DocsShell>
      <SiteFooter />
    </>
  );
}