import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { DocsShell } from "@/components/docs-shell";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { DOCS } from "@/lib/docs";

export const dynamicParams = false;

export function generateStaticParams() {
  return DOCS.map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const doc = DOCS.find((d) => d.slug === params.slug);
  if (!doc) return { title: "Not found" };
  return { title: doc.title, description: doc.description, alternates: { canonical: `/docs/${doc.slug}` } };
}

export default function DocPage({ params }: { params: { slug: string } }) {
  const i = DOCS.findIndex((d) => d.slug === params.slug);
  if (i === -1) notFound();
  const doc = DOCS[i] as NonNullable<(typeof DOCS)[number]>;
  const prev = DOCS[i - 1];
  const next = DOCS[i + 1];

  return (
    <>
      <SiteNav />
      <DocsShell>
        <article className="min-w-0 flex-1">
          <h1 className="text-3xl font-bold tracking-tight">{doc.title}</h1>
          <p className="mt-2 max-w-prose text-sm leading-relaxed text-text-muted">{doc.description}</p>
          <div className="docs-body mt-8 max-w-prose text-sm leading-relaxed">{doc.body}</div>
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
      </DocsShell>
      <SiteFooter />
    </>
  );
}