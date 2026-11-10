import type { Metadata } from "next";
import { CheckCircle } from "@phosphor-icons/react/dist/ssr";
import { Button } from "@nairacloud/ui";
import { Faq } from "@/components/faq";
import { HeroBackground } from "@/components/hero-background";
import { CtaOrbit } from "@/components/marketing/cta-orbit";
import { FAQ_ITEMS } from "@/components/marketing/faq-data";
import { FadeIn, Stagger, StaggerItem } from "@/components/marketing/motion";
import { FrameSection, SectionHeading, SectionLabel } from "@/components/marketing/primitives";
import { PricingGrid, SharedDedicatedTable } from "@/components/marketing/pricing-grid";
import { getPlans } from "@/lib/public";
import { SIGNUP_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "NairaCloud shared and dedicated plans priced in naira. Every tier ships two ways — shared cluster or dedicated node.",
  alternates: { canonical: "/pricing" },
};

const INCLUDED = [
  "Guest SSH access",
  "Ubuntu or Debian images",
  "Persistent storage",
  "Live usage metrics",
  "Browser console",
  "Invoices in naira",
  "3-day payment grace period",
  "Support from the people who run the nodes",
];

export default async function PricingPage() {
  const plans = await getPlans();
  return (
    <>
      <FrameSection innerClassName="relative isolate overflow-hidden pb-16 pt-16 sm:pb-20 sm:pt-24">
        <HeroBackground />
        <FadeIn>
          <SectionHeading
            as="h1"
            align="center"
            title="Simple plans. Naira prices."
            description="Every plan includes guest SSH, a browser console, and invoices in naira. Pay monthly by card; change plans any time."
          />
        </FadeIn>

        <FadeIn delay={0.1} className="mt-12 md:mt-16">
          {plans ? (
            <PricingGrid plans={plans} />
          ) : (
            <p className="mx-auto max-w-xl rounded-xl border border-border bg-card p-6 text-center text-sm text-text-muted">
              Live pricing is unreachable right now. Check the{" "}
              <a href="/status" className="text-text underline underline-offset-4 hover:text-accent">
                status page
              </a>{" "}
              or try again shortly.
            </p>
          )}
        </FadeIn>
      </FrameSection>

      <FrameSection label={<SectionLabel n={1} total={3}>Every plan</SectionLabel>}>
        <FadeIn>
          <SectionHeading title="Included in every plan" description="No add-ons to unlock the basics." />
        </FadeIn>
        <Stagger className="mt-12 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
          {INCLUDED.map((it) => (
            <StaggerItem key={it} className="flex items-start gap-3 bg-card p-6 text-[15px] text-text-secondary">
              <CheckCircle weight="fill" className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden />
              {it}
            </StaggerItem>
          ))}
        </Stagger>
      </FrameSection>

      <FrameSection label={<SectionLabel n={2} total={3}>Shared vs dedicated</SectionLabel>}>
        <FadeIn>
          <SectionHeading title="Shared vs dedicated" description="Every tier ships two ways: a shared cluster plan and a dedicated node plan." />
        </FadeIn>
        <div className="mt-12 overflow-hidden rounded-xl border border-border bg-border">
          <table className="w-full text-left text-sm text-text-secondary">
            <thead>
              <tr className="bg-surface">
                <th className="p-4 font-medium text-text">Tier</th>
                <th className="p-4 font-medium text-text">Shared cluster</th>
                <th className="p-4 font-medium text-text">Dedicated node</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              <tr className="bg-card">
                <td className="p-4">FREE · 512 MB · 0.5 vCPU · 10 GB</td>
                <td className="p-4">₦0 / month</td>
                <td className="p-4">₦0 / month</td>
              </tr>
              <tr className="bg-surface">
                <td className="p-4">STARTER · 1 GB · 1 vCPU · 20 GB</td>
                <td className="p-4">₦4,000 / month</td>
                <td className="p-4">₦5,000 / month</td>
              </tr>
              <tr className="bg-card">
                <td className="p-4">BASIC · 2 GB · 2 vCPU · 40 GB</td>
                <td className="p-4">₦6,000 / month</td>
                <td className="p-4">₦7,000 / month</td>
              </tr>
              <tr className="bg-surface">
                <td className="p-4">STANDARD · 4 GB · 4 vCPU · 80 GB</td>
                <td className="p-4">₦9,000 / month</td>
                <td className="p-4">₦10,000 / month</td>
              </tr>
              <tr className="bg-card">
                <td className="p-4">PRO · 8 GB · 4 vCPU · 100 GB</td>
                <td className="p-4">₦12,000 / month</td>
                <td className="p-4">₦13,000 / month</td>
              </tr>
            </tbody>
          </table>
          <div className="mt-6 p-4 rounded-lg bg-surface border border-border-subtle">
            <p className="mb-2 text-xs font-medium text-text">What differs between shared and dedicated</p>
            <ul className="text-xs text-text-secondary space-y-1 list-disc pl-5">
              <li><strong>RAM, vCPU and disk</strong> are identical within a tier.</li>
              <li><strong>Shared cluster:</strong> node&rsquo;s public IPv4 shared with other instances, SSH on a unique host port, websites hostname-routed via the node edge, read-only rootfs, no clusters, multi-tenant.</li>
              <li><strong>Dedicated node:</strong> your own routed public IPv4, SSH on port 22, websites direct on your IP (80/443), privileged (clusters, KVM, GPU), single-tenant.</li>
            </ul>
          </div>
        </div>
      </FrameSection>

      <FrameSection label={<SectionLabel n={3} total={3}>FAQ</SectionLabel>}>
        <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
          <FadeIn className="lg:sticky lg:top-28 lg:self-start">
            <SectionHeading title="Questions, answered" />
          </FadeIn>
          <FadeIn delay={0.1}>
            <Faq items={FAQ_ITEMS} />
          </FadeIn>
        </div>
      </FrameSection>

      <FrameSection innerClassName="relative isolate overflow-hidden py-28 text-center md:py-36">
        <CtaOrbit />
        <FadeIn>
          <h2 className="text-balance text-4xl font-semibold tracking-[-0.04em] sm:text-5xl">Start free. Upgrade when it hurts.</h2>
          <p className="mx-auto mt-5 max-w-md text-lg text-text-secondary">Begin on the free plan and move up the moment your project needs it.</p>
          <Button asChild size="lg" className="mt-9">
            <a href={SIGNUP_URL}>Sign up</a>
          </Button>
        </FadeIn>
      </FrameSection>
    </>
  );
}
