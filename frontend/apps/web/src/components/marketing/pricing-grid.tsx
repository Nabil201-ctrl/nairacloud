import { Check } from "@phosphor-icons/react/dist/ssr";
import { Button, cn } from "@nairacloud/ui";
import { groupPlansByTier, type Plan, type PlanTier } from "@/lib/public";
import { ngn } from "@/lib/plans";
import { SIGNUP_URL } from "@/lib/site";

export function isFeaturedPlan(p: Plan): boolean {
  return p.slug === "starter" || p.name.toLowerCase() === "starter";
}

const ram = (mb: number) => (mb >= 1024 ? `${(mb / 1024).toFixed(mb % 1024 === 0 ? 0 : 1)} GB` : `${mb} MB`);

function tierSpecs(tier: Pick<Plan, "cpu" | "ramMb" | "storageGb">): string[] {
  return [`${tier.cpu} vCPU`, `${ram(tier.ramMb)} RAM`, `${tier.storageGb} GB storage`];
}

/**
 * Pricing cards grouped by size tier. Shared cluster plans appear first,
 * then dedicated nodes in their own section below. Every tier ships at
 * least one way — shared cluster or dedicated node.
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
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3 lg:gap-8">
      {/* Shared cluster plans */}
      {sharedTiers.length > 0 && (
        <div className="col-span-full">
          <h2 className="mt-12 mb-6 text-base font-medium text-text uppercase tracking-wider">
            Shared cluster
          </h2>
          <div className="rounded-xl border border-warning/10 bg-warning/[0.02] px-4 py-3 mb-6">
            <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-warning/10 text-warning">
              <span aria-hidden className="h-1 w-1 rounded-full bg-warning" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-warning">Shared server</p>
              <p className="text-xs leading-relaxed text-warning">
                Multiple customers share one server’s CPU, RAM, and disk. Your instance is isolated, but
                the physical host is shared.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3 lg:gap-8">
            {sharedTiers.map((tier) => {
              const featured = isFeaturedPlan(tier.shared!);
              const limited = tier.shared!.status === "LIMITED";
              const free = tier.shared!.priceNgn === 0;

              return (
                <article
                  key={`shared-${tier.key}`}
                  className={cn(
                    "relative flex h-full flex-col overflow-hidden rounded-2xl border bg-card p-5 transition-shadow sm:p-6",
                    featured
                      ? "border-accent/50 bg-main ring-1 ring-accent/25 lg:-translate-y-1 lg:shadow-lg"
                      : "border-border hover:border-border/80",
                    limited && "opacity-90",
                  )}
                >
                  {featured && <span className="absolute inset-x-0 top-0 h-1 bg-accent" aria-hidden />}

                  <header className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-base font-medium tracking-tight text-text sm:text-lg">
                        {tier.label}
                      </h3>
                      {featured && (
                        <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[11px] font-medium text-accent">
                          Popular
                        </span>
                      )}
                      {limited && (
                        <span className="rounded-full bg-warning/10 px-2 py-0.5 text-[11px] font-medium text-warning">
                          Limited
                        </span>
                      )}
                      {free && (
                        <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] font-medium text-text-muted">
                          Free
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-xs text-text-muted">
                      {ram(tier.shared!.ramMb)} · {tier.shared!.cpu} vCPU · {tier.shared!.storageGb} GB
                    </p>
                  </header>

                  <div className="mt-5 space-y-3 border-t border-border pt-5">
                    <div className="flex items-baseline justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-text-muted">Shared cluster</p>
                        <p className="text-[11px] text-text-muted">Shared server · multi-tenant</p>
                      </div>
                      <p className="shrink-0 font-mono text-xl font-medium tabular-nums text-text sm:text-2xl">
                        {ngn(tier.shared!.priceNgn)}
                        <span className="text-xs font-normal text-text-muted">/mo</span>
                      </p>
                    </div>
                  </div>

                  <details className="mt-5 group rounded-lg border border-border bg-surface">
                    <summary className="cursor-pointer list-none px-3 py-2 text-xs font-medium text-text-muted hover:bg-accent/5">
                      What&rsquo;s included
                    </summary>
                    <ul className="mt-3 space-y-2">
                      {tierSpecs(tier.shared!).map((s) => (
                        <li key={s} className="flex items-start gap-2 text-sm text-text-secondary">
                          <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-surface">
                            <Check weight="bold" className="h-2.5 w-2.5 text-accent" aria-hidden />
                          </span>
                          <span className="min-w-0 leading-snug">{s}</span>
                        </li>
                      ))}
                    </ul>
                  </details>

                  <div className="mt-auto flex flex-col gap-2 pt-6">
                    <Button
                      asChild
                      variant={featured && !limited ? "default" : "secondary"}
                      className="w-full"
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
        </div>
      )}

      {/* Dedicated nodes */}
      {dedicatedTiers.length > 0 && (
        <div className="col-span-full">
          <h2 className="mt-12 mb-6 text-base font-medium text-text uppercase tracking-wider">
            Dedicated nodes
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {dedicatedTiers.map((tier) => {
              const featured = isFeaturedPlan(tier.dedicated!);
              const limited = tier.dedicated!.status === "LIMITED";
              const free = tier.dedicated!.priceNgn === 0;

              return (
                <article
                  key={`dedicated-${tier.key}`}
                  className={cn(
                    "relative flex h-full flex-col overflow-hidden rounded-2xl border bg-card p-5 transition-shadow sm:p-6",
                    featured
                      ? "border-accent/50 bg-main ring-1 ring-accent/25 lg:-translate-y-1 lg:shadow-lg"
                      : "border-border hover:border-border/80",
                    limited && "opacity-90",
                  )}
                >
                  {featured && <span className="absolute inset-x-0 top-0 h-1 bg-accent" aria-hidden />}

                  <header className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-base font-medium tracking-tight text-text sm:text-lg">
                        {tier.label}
                      </h3>
                      {featured && (
                        <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[11px] font-medium text-accent">
                          Popular
                        </span>
                      )}
                      {limited && (
                        <span className="rounded-full bg-warning/10 px-2 py-0.5 text-[11px] font-medium text-warning">
                          Limited
                        </span>
                      )}
                      {free && (
                        <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] font-medium text-text-muted">
                          Free
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-xs text-text-muted">
                      {ram(tier.dedicated!.ramMb)} · {tier.dedicated!.cpu} vCPU · {tier.dedicated!.storageGb} GB
                    </p>
                  </header>

                  <div className="mt-5 space-y-3 border-t border-border pt-5">
                    <div className="flex items-baseline justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-text-muted">Dedicated node</p>
                        <p className="text-[11px] text-text-muted">Single-tenant hosting</p>
                      </div>
                      <p className="shrink-0 font-mono text-xl font-medium tabular-nums text-text sm:text-2xl">
                        Contact us
                      </p>
                    </div>
                  </div>

                  <details className="mt-5 group rounded-lg border border-border bg-surface">
                    <summary className="cursor-pointer list-none px-3 py-2 text-xs font-medium text-text-muted hover:bg-accent/5">
                      What&rsquo;s included
                    </summary>
                    <ul className="mt-3 space-y-2">
                      {tierSpecs(tier.dedicated!).map((s) => (
                        <li key={s} className="flex items-start gap-2 text-sm text-text-secondary">
                          <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-surface">
                            <Check weight="bold" className="h-2.5 w-2.5 text-accent" aria-hidden />
                          </span>
                          <span className="min-w-0 leading-snug">{s}</span>
                        </li>
                      ))}
                      <li className="flex items-start gap-2 text-sm text-text-secondary">
                        <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-surface">
                          <Check weight="bold" className="h-2.5 w-2.5 text-accent" aria-hidden />
                        </span>
                        <span className="min-w-0 leading-snug">Your own IP address</span>
                      </li>
                    </ul>
                  </details>

                  <div className="mt-auto flex flex-col gap-2 pt-6">
                    <Button asChild variant="outline" className="w-full">
                      <a href="/contact">Coming soon</a>
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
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
          <tbody className="divide-y divide-border-subtle">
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
