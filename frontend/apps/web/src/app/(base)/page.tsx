import type { Metadata } from "next";
import type { ReactNode } from "react";
import {
  ArrowRight,
  ArrowsLeftRight,
  Browser,
  CaretRight,
  ChartLineUp,
  CheckCircle,
  CreditCard,
  CurrencyDollar,
  Key,
  Lifebuoy,
  Receipt,
  RocketLaunch,
  TerminalWindow,
} from "@phosphor-icons/react/dist/ssr";
import { Button, cn } from "@nairacloud/ui";
import { Faq } from "@/components/faq";
import { HeroBackground } from "@/components/hero-background";
import { CodeTabs } from "@/components/marketing/code-tabs";
import { CtaOrbit } from "@/components/marketing/cta-orbit";
import { DeployPipeline } from "@/components/marketing/deploy-pipeline";
import { FAQ_ITEMS } from "@/components/marketing/faq-data";
import { CheckoutVisual, GraceVisual, NairaInvoiceVisual, ProvisionVisual, SupportVisual, TerminalVisual } from "@/components/marketing/feature-visuals";
import { HeroConsole } from "@/components/marketing/hero-console";
import { InstanceShowcase } from "@/components/marketing/instance-showcase";
import { FadeIn, Stagger, StaggerItem } from "@/components/marketing/motion";
import { NairaCompare } from "@/components/marketing/naira-compare";
import { FrameSection, SectionHeading, SectionLabel } from "@/components/marketing/primitives";
import { PricingGrid } from "@/components/marketing/pricing-grid";
import { FirstUsersBanner } from "@/components/marketing/first-users-banner";
import { DISTROS } from "@/lib/catalog";
import { getPlans, getPublicStats, type Plan } from "@/lib/public";
import { LOGIN_URL, SIGNUP_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "NairaCloud — Lightweight developer cloud",
  description:
    "Launch Linux instances in minutes, or migrate an existing server onto NairaCloud. SSH in, attach a domain, pay in naira with Paystack.",
  alternates: { canonical: "/" },
};

const MIGRATION_STEPS = [
  {
    n: "01",
    title: "Connect your old server",
    body: "Give us SSH access. Discovery is read-only — nothing is copied until you approve.",
  },
  {
    n: "02",
    title: "Review the inventory",
    body: "See apps, databases, and files we found. Pick what moves and which instance receives it.",
  },
  {
    n: "03",
    title: "Cut over when ready",
    body: "We copy selected data into NairaCloud. DNS and the source stay yours until you change them.",
  },
] as const;

type Feature = { icon: typeof CurrencyDollar; tag: string; title: string; body: string; visual: ReactNode; link?: { href: string; label: string } };

const FEATURES: Feature[] = [
  {
    icon: CurrencyDollar,
    tag: "Naira billing",
    title: "Priced in naira",
    body: "Flat monthly prices in NGN. No dollar card, no FX markup. The number on the plan is the number on your invoice.",
    visual: <NairaInvoiceVisual />,
    link: { href: "/pricing", label: "See pricing" },
  },
  {
    icon: CreditCard,
    tag: "Payments",
    title: "Pay with Paystack",
    body: "Card checkout in naira. Receipts and invoices land in your dashboard after each charge.",
    visual: <CheckoutVisual />,
  },
  {
    icon: RocketLaunch,
    tag: "Provisioning",
    title: "Online in minutes",
    body: "Pick a plan and image, pay, and the instance provisions itself. SSH is ready when status hits Running.",
    visual: <ProvisionVisual />,
    link: { href: "/first-vps", label: "First instance guide" },
  },
  {
    icon: ArrowsLeftRight,
    tag: "Migration",
    title: "Bring an existing server",
    body: "Connect over SSH, review a read-only inventory, then move apps and data onto NairaCloud when you approve.",
    visual: <ProvisionVisual />,
    link: { href: "/dashboard/migrations/new", label: "Start a migration" },
  },
  {
    icon: TerminalWindow,
    tag: "Access",
    title: "SSH from minute one",
    body: "Add your key at create time. Every instance gets guest SSH plus a browser console when you need a quick shell.",
    visual: <TerminalVisual />,
    link: { href: "/docs", label: "Read the docs" },
  },
  {
    icon: Receipt,
    tag: "Billing",
    title: "Clear usage",
    body: "Plan allowance plus optional overage. Grace warnings before anything is suspended — no silent surprises.",
    visual: <GraceVisual />,
  },
  {
    icon: Lifebuoy,
    tag: "Support",
    title: "Real support",
    body: "Tickets answered by the people who run the nodes — not a script in another timezone.",
    visual: <SupportVisual />,
  },
];

const DASHBOARD_POINTS = [
  { icon: ChartLineUp, title: "Live metrics", body: "CPU, memory, disk and network for every instance." },
  { icon: Browser, title: "Browser console", body: "Open a shell from the instance page when SSH is not handy." },
  { icon: Key, title: "SSH & API keys", body: "Manage access keys without SSHing in first." },
  { icon: Receipt, title: "Invoices", body: "Every charge in naira, ready whenever you need it." },
];

const DEV_POINTS = [
  "Ubuntu and Debian images with guest SSH",
  "Your SSH key is authorized at provision time",
  "API keys for scripts and automation",
  "Domains, HTTPS, and published ports from the dashboard",
];

function cheapestPaid(plans: Plan[]): Plan | null {
  const paid = plans.filter((p) => p.status === "ACTIVE" && p.priceNgn > 0).sort((a, b) => a.priceNgn - b.priceNgn);
  return paid[0] ?? null;
}

const PAD = "px-5 sm:px-10 lg:px-14";

export default async function Home() {
  const plans = await getPlans();
  const stats = await getPublicStats();
  const from = plans ? cheapestPaid(plans) : null;
  const hasFree = Boolean(plans?.some((p) => p.status === "ACTIVE" && p.priceNgn === 0));
  const showPricing = Boolean(plans && plans.length > 0);

  // Section numbers follow what actually renders.
  const order = ["how", "migrate", "platform", "dashboard", "billing"];
  if (showPricing) order.push("pricing");
  order.push("developers", "faq");
  const label = (key: string, text: string) =>
    <SectionLabel n={order.indexOf(key) + 1} total={order.length}>{text}</SectionLabel>;

  return (
    <>
      {/* ── Hero ───────────────────────────────────────────────────────── */}
      <FrameSection innerClassName="relative isolate overflow-hidden pb-20 pt-16 sm:pt-24 md:pb-24">
        <HeroBackground />
        <div className="mx-auto flex max-w-6xl flex-col items-center text-center">
          <FadeIn>
            <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button asChild size="sm" variant="outline">
                <a href={LOGIN_URL}>Login</a>
              </Button>
              <Button asChild size="sm">
                <a href={SIGNUP_URL}>Sign up</a>
              </Button>
            </div>
          </FadeIn>

          <FadeIn delay={0.08}>
            <h1 className="mt-8 max-w-[68rem] text-4xl font-semibold leading-[1.12] tracking-[-0.055em] text-text sm:text-5xl lg:text-6xl xl:text-[4rem]">
              Build, deploy and run your apps on one lightweight developer cloud.
            </h1>
          </FadeIn>

          <FadeIn delay={0.16}>
            <p className="mx-auto mt-7 max-w-[36rem] text-lg leading-relaxed text-text-secondary">
              Linux instances priced in naira — or migrate a server you already run. Pay with Paystack, SSH in, attach a domain.
            </p>
          </FadeIn>

          <FadeIn delay={0.22}>
            <p className="mt-6 flex flex-wrap items-center justify-center gap-2 text-sm text-text-secondary">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-bg px-3 py-1">
                <span className="h-2 w-2 rounded-full bg-accent" aria-hidden /> SSH · domains · HTTPS
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-bg px-3 py-1">
                Migrate supported Linux workloads
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-bg px-3 py-1">
                Docker plans available
              </span>
            </p>
          </FadeIn>

          <FadeIn delay={0.24}>
            <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button asChild size="lg">
                <a href={SIGNUP_URL}>
                  Get started
                  <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
                </a>
              </Button>
              <Button asChild size="lg" variant="outline">
                <a href="/dashboard/migrations/new">Migrate a server</a>
              </Button>
            </div>
          </FadeIn>

          {from && (
            <FadeIn delay={0.32}>
              <p className="mt-8 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 font-mono text-[13px] text-text-muted">
                <span className="flex items-center gap-2">
                  <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-accent" />
                  Instances from <span className="font-mono text-text">₦{Math.round(from.priceNgn).toLocaleString("en-NG")}</span>
                  /month
                </span>
                {hasFree && <span>· Free plan available</span>}
              </p>
            </FadeIn>
          )}
        </div>

        <div className="mx-auto mt-16 max-w-3xl text-left">
          <HeroConsole />
        </div>
      </FrameSection>

      {/* ── Trust cells: OS images ── */}
      <FrameSection innerClassName="p-0 sm:p-0 lg:p-0 md:py-0">
        <ul className="grid grid-cols-2 gap-px bg-border sm:grid-cols-3 lg:grid-cols-7" aria-label="Supported operating systems">
          <li className={cn("col-span-2 flex items-center bg-bg py-7 text-[15px] leading-snug text-text-secondary lg:col-span-2", PAD)}>
            <span>
              Familiar Linux images. Ready to SSH.
            </span>
          </li>
          {DISTROS.map((d) => (
            <li key={d.slug} className="flex items-center justify-center gap-2.5 bg-bg py-7 font-mono text-[13px] text-text-secondary">
              <img src={d.logo} alt="" width={20} height={20} className="h-5 w-5 object-contain" loading="lazy" aria-hidden />
              {d.name}
            </li>
          ))}
        </ul>
      </FrameSection>

      {/* ── Supported open-source platforms (marketplace apps) ── disabled ────────────────────────────── */}
      {/* <FrameSection innerClassName="p-0 sm:p-0 lg:p-0 md:py-0">
        <div className={cn("flex flex-col gap-6 border-t border-border py-10 sm:flex-row sm:items-center sm:justify-between", PAD)}>
          <FadeIn>
            <p className="max-w-sm text-[15px] leading-snug text-text-secondary">
              {PLATFORMS.length} open-source platforms, <span className="text-accent">installed and configured for you</span> — no Docker knowledge required.
            </p>
          </FadeIn>
          <Stagger className="flex flex-wrap items-center gap-x-8 gap-y-5">
            {PLATFORMS.map((p) => (
              <StaggerItem key={p.slug} className="flex items-center gap-2.5" >
                <img src={p.logo} alt={`${p.name} logo`} width={22} height={22} className="h-[22px] w-[22px] object-contain" loading="lazy" />
                <span className="font-mono text-[13px] text-text-secondary">{p.name}</span>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </FrameSection> */}

      {/* ── 01 How it works ────────────────────────────────────────────── */}
      <FrameSection label={label("how", "How it works")}>
        <FadeIn>
          <SectionHeading title="Checkout to SSH in one flow." description="Pick a plan, pay in naira, watch provisioning in the dashboard, then SSH in." />
        </FadeIn>
        <FadeIn delay={0.1} className="mt-14">
          <DeployPipeline />
        </FadeIn>
      </FrameSection>

      {/* ── 02 Migrate ─────────────────────────────────────────────────── */}
      <FrameSection label={label("migrate", "Migrate")}>
        <FadeIn>
          <SectionHeading
            title="Leave the old VPS behind."
            description="Move supported applications and databases from an existing Linux server. Review compatibility before approving your migration — inventory first, cut over only when you approve."
          />
        </FadeIn>
        <Stagger className="mt-12 grid gap-4 md:grid-cols-3">
          {MIGRATION_STEPS.map((step) => (
            <StaggerItem key={step.n}>
              <article className="h-full rounded-2xl border border-border bg-card p-6 sm:p-7">
                <p className="font-mono text-xs font-medium tracking-wider text-accent">{step.n}</p>
                <h3 className="mt-3 text-lg font-medium tracking-tight text-text">{step.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-text-muted">{step.body}</p>
              </article>
            </StaggerItem>
          ))}
        </Stagger>
        <FadeIn delay={0.12} className="mt-10 flex flex-col items-start gap-3 sm:flex-row sm:items-center">
          <Button asChild>
            <a href="/dashboard/migrations/new">
              Start a migration
              <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
            </a>
          </Button>
          <p className="text-sm text-text-secondary">
            Read-only discovery. You approve before anything is copied.
          </p>
        </FadeIn>
      </FrameSection>

      {/* ── 03 Platform ────────────────────────────────────────────────── */}
      <FrameSection label={label("platform", "Platform")} innerClassName="p-0 sm:p-0 lg:p-0 md:py-0">
        <div className={cn("py-16 md:py-20", PAD)}>
          <FadeIn>
            <SectionHeading
              title="What you get today."
              description="Container-based Linux instances, NGN billing, SSH, domains, and a dashboard that covers the day-to-day — not a fake enterprise VPS brochure."
            />
          </FadeIn>
        </div>
        <Stagger className="grid grid-cols-1 gap-px border-t border-border bg-border md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <StaggerItem key={f.title} className="flex">
              <article className={cn("flex w-full flex-col bg-card py-8 transition-colors hover:bg-main lg:py-10", PAD)}>
                <span className="inline-flex w-fit items-center gap-2 rounded-full border border-border bg-main px-3 py-1.5 text-[13px] text-text-secondary">
                  <f.icon className="h-4 w-4 text-accent" weight="duotone" aria-hidden />
                  {f.tag}
                </span>
                <h3 className="mt-6 text-xl font-medium tracking-tight text-text">{f.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-text-muted">{f.body}</p>
                {f.link && (
                  <a href={f.link.href} className="mt-4 inline-flex w-fit items-center gap-1 text-sm text-accent hover:underline hover:underline-offset-4">
                    {f.link.label} <CaretRight className="h-3.5 w-3.5" aria-hidden />
                  </a>
                )}
                <div className="mt-8 flex flex-1 items-end">
                  <div className="w-full">{f.visual}</div>
                </div>
              </article>
            </StaggerItem>
          ))}
        </Stagger>
      </FrameSection>

      {/* ── 03 Dashboard ───────────────────────────────────────────────── */}
      <FrameSection label={label("dashboard", "Dashboard")} innerClassName="p-0 sm:p-0 lg:p-0 md:py-0">
        <div className={cn("py-16 md:py-20", PAD)}>
          <FadeIn>
            <SectionHeading title="One dashboard for every instance." description="Live usage, browser console, restart and rebuild — plus billing, keys, and support in the same place." />
          </FadeIn>
        </div>
        <div className="grid border-t border-border lg:grid-cols-[1.55fr_1fr]">
          <div className={cn("bg-sidebar py-10 md:py-14", PAD)}>
            <InstanceShowcase />
          </div>
          <Stagger className="divide-y divide-border border-t border-border lg:border-l lg:border-t-0">
            {DASHBOARD_POINTS.map((p) => (
              <StaggerItem key={p.title} className={cn("py-7", PAD)}>
                <h3 className="flex items-center gap-3 text-lg font-medium text-text">
                  <p.icon className="h-5 w-5 text-accent" weight="duotone" aria-hidden />
                  {p.title}
                </h3>
                <p className="mt-2 text-[15px] leading-relaxed text-text-muted">{p.body}</p>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </FrameSection>

      {/* ── 04 Billing ─────────────────────────────────────────────────── */}
      <FrameSection label={label("billing", "Billing")}>
        <FadeIn>
          <SectionHeading
            title="Monthly pricing in naira."
            description="One flat plan price, paid by card via Paystack. Overage is explicit when you go past your allowance."
          />
        </FadeIn>
        <div className="mt-14">
          <NairaCompare />
        </div>
        <p className="mt-10 text-center text-sm text-text-secondary">
          Pay in NGN. Keep the FX markup and dollar-card friction off your invoice.
        </p>
      </FrameSection>

      {/* ── 05 Pricing ─────────────────────────────────────────────────── */}
      {showPricing && plans && (
        <FrameSection label={label("pricing", "Pricing")}>
          <FadeIn>
            <SectionHeading
              align="center"
              title="Find the right instance size."
              description="Choose a shared Linux instance with clear monthly pricing in naira. SSH, domains, and a dashboard included."
            />
          </FadeIn>
          <FadeIn delay={0.1} className="mt-12 md:mt-14">
            <FirstUsersBanner className="mb-6" />
            <PricingGrid plans={plans} compact limit={4} />
          </FadeIn>
          <FadeIn delay={0.16} className="mt-8 flex justify-center">
            <Button asChild variant="outline" className="group">
              <a href="/pricing">
                Compare all plans <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
              </a>
            </Button>
          </FadeIn>
        </FrameSection>
      )}

      {/* ── 06 Developers ──────────────────────────────────────────────── */}
      <FrameSection label={label("developers", "For developers")}>
        <div className="grid gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-end">
          <FadeIn>
            <SectionHeading title="Built for builders." description="Guest SSH from minute one, API keys for automation, and dashboard controls for domains and ports." />
          </FadeIn>
          <Stagger className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            {DEV_POINTS.map((p) => (
              <StaggerItem key={p} className="flex items-start gap-3 text-[15px] text-text-secondary">
                <CheckCircle weight="fill" className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden />
                {p}
              </StaggerItem>
            ))}
          </Stagger>
        </div>
        <FadeIn delay={0.1} className="mt-14">
          <CodeTabs />
        </FadeIn>
      </FrameSection>

      {/* ── Social proof ─────────────────────────────────────────────── */}
      {stats?.customers && (
        <FrameSection innerClassName="py-10 md:py-14">
          <FadeIn>
            <div className="max-w-3xl mx-auto rounded-xl border border-border bg-card p-10 sm:p-14 text-center">
              <p className="text-lg leading-relaxed text-text-secondary">
                {stats.customers.toLocaleString("en-NG")} builders shipping here — instances priced in naira.
              </p>
            </div>
          </FadeIn>
        </FrameSection>
      )}

      {/* ── 08 FAQ ─────────────────────────────────────────────────────── */}
      <FrameSection label={label("faq", "FAQ")}>
        <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
          <FadeIn className="lg:sticky lg:top-28 lg:self-start">
            <SectionHeading title="Questions, answered" description="The short version of how NairaCloud works today." />
          </FadeIn>
          <FadeIn delay={0.1}>
            <Faq items={FAQ_ITEMS} />
          </FadeIn>
        </div>
      </FrameSection>

      {/* ── Closing CTA ────────────────────────────────────────────────── */}
      <FrameSection innerClassName="relative isolate overflow-hidden py-28 text-center md:py-36">
        <CtaOrbit />
        <FadeIn>
          <h2 className="mx-auto max-w-3xl text-balance text-4xl font-semibold leading-[1.04] tracking-[-0.04em] sm:text-5xl md:text-6xl">
            Start shipping — or move over.
          </h2>
          <p className="mx-auto mt-6 max-w-xl text-lg text-text-secondary">
            Create an account, pick a plan, or migrate an existing server onto NairaCloud.
          </p>
          <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button asChild size="lg">
              <a href={SIGNUP_URL}>Get started</a>
            </Button>
            <Button asChild size="lg" variant="outline">
              <a href="/dashboard/migrations/new">Migrate a server</a>
            </Button>
          </div>
          <p className="mt-6 text-xs text-text-muted">
            Already have an account?{" "}
            <a href={LOGIN_URL} className="text-text-secondary underline-offset-4 hover:text-text hover:underline">
              Login
            </a>
            .
          </p>
        </FadeIn>
      </FrameSection>
    </>
  );
}
