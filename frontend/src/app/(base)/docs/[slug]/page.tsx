import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { DOCS } from "@/lib/docs"
import { createMetadata } from "@/lib/metadata"
import { DocPageClient } from "./doc-page-client"

export const dynamicParams = false

export function generateStaticParams() {
  return DOCS.map((doc) => ({ slug: doc.slug }))
}

export async function generateMetadata(props: PageProps<"/docs/[slug]">): Promise<Metadata> {
  const { slug } = await props.params
  const doc = DOCS.find((item) => item.slug === slug)
  if (!doc) return {}
  return createMetadata({ title: doc.title, description: doc.description, path: `/docs/${doc.slug}` })
}

export default async function DocPage(props: PageProps<"/docs/[slug]">) {
  const { slug } = await props.params
  const index = DOCS.findIndex((item) => item.slug === slug)
  if (index === -1) notFound()

  const doc = DOCS[index]
  if (!doc) notFound()

  return <DocPageClient doc={doc} prev={DOCS[index - 1]} next={DOCS[index + 1]} />
}
