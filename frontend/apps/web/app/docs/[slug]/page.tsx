import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { DocsShell } from "@/components/docs-shell";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { DOCS } from "@/lib/docs";
import { DocPageClient } from "./doc-page-client";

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
        <div className="flex-1 lg:grid lg:grid-cols-[1fr_200px] lg:gap-12">
          <DocPageClient doc={doc} prev={prev} next={next} />
        </div>
      </DocsShell>
      <SiteFooter />
    </>
  );
}