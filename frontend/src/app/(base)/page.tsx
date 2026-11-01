import type { Metadata } from "next"

import { siteConfig } from "@/lib/site"
import { socialImages } from "@/lib/metadata"
import { faq } from "@/content/faq"
import { homeCopy } from "@/content/home"
import { runtimes } from "@/content/runtimes"
import { Container } from "@/components/shared/container"
import { SectionWrapper } from "@/components/shared/section-wrapper"
import { CtaBand } from "@/components/marketing/cta-band"
import { DeployConsole } from "@/components/marketing/deploy-console"
import { Faq } from "@/components/marketing/faq"
import { Hero } from "@/components/marketing/hero"
import { JsonLd } from "@/components/marketing/json-ld"
import { ProductCards, type ProductCardItem } from "@/components/marketing/product-cards"
import { DeployIllustration } from "@/components/marketing/product-illustrations"
import { RuntimesStrip } from "@/components/marketing/runtimes-strip"
import { SectionHeader } from "@/components/marketing/section-header"
import { TextPoints } from "@/components/marketing/text-points"

const homeTitle = `${siteConfig.name} — Build, deploy and run apps on a lightweight developer cloud`

export const metadata: Metadata = {
  title: { absolute: homeTitle },
  description: siteConfig.description,
  alternates: { canonical: "/" },
  openGraph: { title: homeTitle, description: siteConfig.description, url: "/", siteName: siteConfig.name, images: socialImages.openGraph },
  twitter: { card: "summary_large_image", title: homeTitle, description: siteConfig.description, images: socialImages.twitter },
}

/** The product family, as Codex-style cards with animated illustrations. */
const products: readonly ProductCardItem[] = [
  { title: "Instances", href: "/dashboard/instances/new", cta: "Launch instance", illustration: "deploy" },
  { title: "Plans", href: "/dashboard", cta: "View plans", illustration: "codepad" },
  { title: "SSH keys", href: "/dashboard", cta: "Manage keys", illustration: "storage" },
  { title: "Billing", href: "/dashboard/usage", cta: "Wallet & billing", illustration: "apis" },
]

/** The homepage is an overview: each product is introduced once and explained on its own page. */
const homeFaq = faq.slice(0, 4)

export default function HomePage() {
  const c = homeCopy
  return (
    <>
      <JsonLd faq={homeFaq} />
      <Hero
        {...c.hero}
        visual={<DeployConsole />}
        mobileVisual={<DeployIllustration />}
        footer={<RuntimesStrip {...c.plans} runtimes={runtimes} />}
      />

      <SectionWrapper id="why">
        <Container>
          <SectionHeader eyebrow={c.why.eyebrow} title={c.why.title} description={c.why.description} />
          <TextPoints items={c.why.points} columns={4} className="mt-12 sm:mt-16" />
        </Container>
      </SectionWrapper>

      <SectionWrapper id="platform">
        <Container>
          <SectionHeader {...c.platform} align="center" className="mx-auto" />
          <ProductCards items={products} className="mt-12 sm:mt-16" />
        </Container>
      </SectionWrapper>

      <SectionWrapper id="galley">
        <Container>
          <SectionHeader {...c.dashboard} />
          <TextPoints items={c.workspace} columns={3} className="mt-12 sm:mt-16" />
        </Container>
      </SectionWrapper>

      <Faq {...c.faq} items={homeFaq} />

      <CtaBand {...c.cta} />
    </>
  )
}
