import { createMetadata } from "@/lib/metadata"
import { DocsShell } from "@/components/marketing/docs-shell"
import { DocsIndex } from "@/components/marketing/docs-index"

export const metadata = createMetadata({
  title: "Documentation",
  description:
    "Guides for renting a cloud server, hosting websites over HTTPS, connecting over SSH, managing billing, and scripting your fleet.",
  path: "/docs",
})

export default function DocsPage() {
  return (
    <DocsShell>
      <DocsIndex />
    </DocsShell>
  )
}
