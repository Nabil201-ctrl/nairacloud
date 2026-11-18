import type { ReactNode } from "react";
import { Warning } from "@phosphor-icons/react/dist/ssr";
import { Button, cn } from "@nairacloud/ui";
import { groupPlansByTier, type Plan } from "@/lib/public";
import { ngn } from "@/lib/plans";
import { SIGNUP_URL } from "@/lib/site";
import { PricingIncluded } from "@/components/marketing/pricing-included";

export function isFeaturedPlan(p: Plan): boolean {
  return p.slug === "starter" || p.name.toLowerCase() === "starter";
}

const ram = (mb: number) => (mb >= 1024 ? `${(mb / 1024).toFixed(mb % 1024 === 0 ? 0 : 1)} GB` : `${mb} MB`);

function tierSpecs(tier: Pick<Plan, "cpu" | "ramMb" | "storageGb">): string[] {
  return [`${tier.cpu} vCPU`, `${ram(tier.ramMb)} RAM`, `${tier.storageGb} GB storage`];
}

/** Small pill used for plan state (Recommended / Limited / Free). */
function Pill({ tone, children }: { tone: "brand" | "warning" | "muted"; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium leading-4",
        tone === "brand" && "bg-brand text-brand-foreground",
        tone === "warning" && "bg-warning/15 text-warning ring-1 ring-inset ring-warning/25",
        tone === "muted" && "bg-surface text-text-muted ring-1 ring-inset ring-border/50",
      )}
    >
      {children}
    </span>
  );
}

/**
 * Pricing cards grouped by size tier. Shared cluster plans appear first,
 * then dedicated nodes in their own section below. Every tier ships at
 * least one way — shared cluster or dedicated node.
 *
 * The two products read differently on purpose: shared cards carry a green
 * tint and a green CTA (affordable, available now), dedicated cards stay
 * neutral with an outline CTA (contact-only, not orderable yet).
 */
export function PricingGrid({
  plans,
  compact = false,
  limit,
}: {
  plans: Plan[];
  compact?: boolean;
  /** Cap how many tiers to show (home teaser). */
  limit?: number;
}) {
  const tiers = groupPlansByTier(plans).slice(0, limit ?? undefined);

  const sharedTiers = tiers.filter((t) => t.shared);
  const dedicatedTiers = tiers.filter((t) => t.dedicated);

  return (
    <div className="grid grid-cols-1 gap-6 sm:gap-8">
      {/* Shared cluster plans */}
      {sharedTiers.length > 0 && (
        <section aria-labelledby="shared-plans-heading">
          <div className="mb-6 mt-10 flex items-center gap-2">
            <h2
              id="shared-plans-heading"
              className="text-xs font-medium uppercase tracking-[0.18em] text-text-muted"
            >
              Shared cluster
            </h2>
            <span className="h-px flex-1 bg-border/60" aria-hidden />
          </div>

          {/* Friendly, prominent warning: shared hardware, isolated instance. */}
          <div className="mb-6 flex items-start gap-3 rounded-xl border border-warning/30 bg-warning/[0.07] px-4 py-3.5 sm:px-5">
            <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-warning/15 text-warning">
              <Warning weight="fill" className="h-4 w-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-warning">Shared server</p>
              <p className="mt-0.5 text-xs leading-relaxed text-text-secondary sm:text-sm">
                Multiple customers share one server&rsquo;s CPU, RAM, and disk. Your instance is
                isolated, but the physical host is shared.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
            {sharedTiers.map((tier) => {
              const plan = tier.shared!;
              const featured = isFeaturedPlan(plan);
              const limited = plan.status === "LIMITED";
              const free = plan.priceNgn === 0;

              return (
                <article
                  key={`shared-${tier.key}`}
                  className={cn(
                    "group relative flex h-full flex-col overflow-hidden rounded-2xl border p-5",
                    "transition-all duration-300 ease-out will-change-transform hover:-translate-y-2",
                    "sm:p-6",
                    // Shared cards: green tint = affordable + available now.
                    featured
                      ? "border-brand/50 bg-brand/[0.07] shadow-lg shadow-brand/10 ring-1 ring-brand/30 hover:shadow-xl hover:shadow-brand/20"
                      : "border-brand/20 bg-brand/[0.04] hover:border-brand/35 hover:shadow-xl hover:shadow-brand/10",
                    limited && "opacity-90",
                  )}
                >
                  <span
                    className={cn(
                      "absolute inset-x-0 top-0 h-1",
                      featured ? "bg-brand" : "bg-brand/40",
                    )}
                    aria-hidden
                  />

                  <header className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-base font-medium tracking-tight text-text sm:text-lg">
                        {tier.label}
                      </h3>
                      {featured && <Pill tone="brand">Recommended</Pill>}
                      {limited && <Pill tone="warning">Limited</Pill>}
                      {free && <Pill tone="muted">Free</Pill>}
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-warning/10 px-2 py-0.5 text-[11px] font-medium text-warning ring-1 ring-inset ring-warning/20">
                        <span className="h-1.5 w-1.5 rounded-full bg-warning" aria-hidden />
                        Shared server
                      </span>
                      <span className="text-xs text-text-muted">
                        {ram(plan.ramMb)} · {plan.cpu} vCPU · {plan.storageGb} GB
                      </span>
                    </div>
                  </header>

                  <div className="mt-5 border-t border-border/60 pt-5">
                    <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-text-muted">Shared cluster</p>
                        <p className="text-[11px] text-text-muted">Multi-tenant · isolated instance</p>
                      </div>
                      <p className="shrink-0 font-mono text-2xl font-semibold tabular-nums leading-none text-text sm:text-[1.7rem]">
                        {ngn(plan.priceNgn)}
                        <span className="ml-1.5 align-baseline text-xs font-normal text-text-muted">
                          /mo
                        </span>
                      </p>
                    </div>
                  </div>

                  <PricingIncluded
                    className="mt-5"
                    items={tierSpecs(plan)}
                    accent={free ? "success" : "brand"}
                  />

                  <div className="mt-auto flex flex-col gap-2 pt-6">
                    <Button
                      asChild
                      variant={limited ? "outline" : "default"}
                      className={cn(
                        "w-full font-medium",
                        free
                          ? // Free plan: oversized, unmistakably green, "start now".
                            "h-11 gap-1.5 bg-success text-brand-foreground text-base font-semibold shadow-lg shadow-success/25 ring-1 ring-inset ring-success/40 hover:bg-success/90 hover:shadow-success/35"
                          : "h-10",
                      )}
                    >
                      <a href={limited ? "/contact" : SIGNUP_URL}>
                        {limited ? "Ask for capacity" : free ? "Start free" : "Get shared"}
                      </a>
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Dedicated nodes */}
      {dedicatedTiers.length > 0 && (
        <section aria-labelledby="dedicated-plans-heading" className="mt-4">
          <div className="mb-6 mt-10 flex items-center gap-2">
            <h2
              id="dedicated-plans-heading"
              className="text-xs font-medium uppercase tracking-[0.18em] text-text-muted"
            >
              Dedicated nodes
            </h2>
            <span className="h-px flex-1 bg-border/60" aria-hidden />
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6">
            {dedicatedTiers.map((tier) => {
              const plan = tier.dedicated!;
              const limited = plan.status === "LIMITED";

              return (
                <article
                  key={`dedicated-${tier.key}`}
                  className={cn(
                    "group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card p-5",
                    "transition-all duration-300 ease-out will-change-transform hover:-translate-y-2",
                    "hover:border-border hover:shadow-xl hover:shadow-black/20",
                    "sm:p-6",
                    limited && "opacity-90",
                  )}
                >
                  <span className="absolute inset-x-0 top-0 h-1 bg-border/70" aria-hidden />

                  <header className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-base font-medium tracking-tight text-text sm:text-lg">
                        {tier.label}
                      </h3>
                      {limited && <Pill tone="warning">Limited</Pill>}
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2 py-0.5 text-[11px] font-medium text-text-muted ring-1 ring-inset ring-border/50">
                        <span className="h-1.5 w-1.5 rounded-full bg-text-muted" aria-hidden />
                        Dedicated node
                      </span>
                      <span className="text-xs text-text-muted">
                        {ram(plan.ramMb)} · {plan.cpu} vCPU · {plan.storageGb} GB
                      </span>
                    </div>
                  </header>

                  <div className="mt-5 border-t border-border/60 pt-5">
                    <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-text-muted">Dedicated node</p>
                        <p className="text-[11px] text-text-muted">Single-tenant hosting</p>
                      </div>
                      <p className="shrink-0 font-mono text-2xl font-semibold leading-none text-text">
                        Contact us
                      </p>
                    </div>
                  </div>

                  <PricingIncluded
                    className="mt-5"
                    items={[...tierSpecs(plan), "Your own IP address"]}
                  />

                  <div className="mt-auto flex flex-col gap-2 pt-6">
                    <Button asChild variant="outline" className="h-10 w-full font-medium">
                      <a href="/contact">Coming soon</a>
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

/** Live shared vs dedicated comparison table built from the plan catalog. */
export function SharedDedicatedTable({ plans }: { plans: Plan[] }) {
  const tiers = groupPlansByTier(plans);
  if (tiers.length === 0) return null;

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-border">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[36rem] text-left text-sm text-text-secondary">
          <thead>
            <tr className="bg-surface">
              <th className="p-4 font-medium text-text">Tier</th>
              <th className="p-4 font-medium text-text">Shared cluster</th>
              <th className="p-4 font-medium text-text">Dedicated node</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {tiers.map((tier, index) => (
              <tr key={tier.key} className={index % 2 === 0 ? "bg-card" : "bg-surface"}>
                <td className="p-4 text-text">
                  <span className="font-medium">{tier.label}</span>
                  <span className="mt-0.5 block text-xs text-text-muted">
                    {ram(tier.ramMb)} · {tier.cpu} vCPU · {tier.storageGb} GB
                  </span>
                </td>
                <td className="p-4 font-mono tabular-nums">
                  {tier.shared ? `${ngn(tier.shared.priceNgn)} / month` : "—"}
                </td>
                <td className="p-4 font-mono tabular-nums">
                  {tier.dedicated ? "Contact us" : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
