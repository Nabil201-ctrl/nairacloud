import { Check } from "@phosphor-icons/react/dist/ssr";
import { Button, cn } from "@nairacloud/ui";
import { groupPlansByTier, type Plan, type PlanTier } from "@/lib/public";
import { ngn } from "@/lib/plans";
import { SIGNUP_URL } from "@/lib/site";

export function isFeaturedPlan(p: Plan): boolean {
  return p.slug === "starter" || p.name.toLowerCase() === "starter";
}

const ram = (mb: number) => (mb >= 1024 ? `${(mb / 1024).toFixed(mb % 1024 === 0 ? 0 : 1)} GB` : `${mb} MB`);

function tierSpecs(tier: PlanTier): string[] {
  return [
    `${tier.cpu} vCPU`,
    `${ram(tier.ramMb)} RAM`,
    `${tier.storageGb} GB storage`,
  ];
}

/**
 * Pricing cards use the same compact, information-first visual language as
 * the plan cards in the instance order flow.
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

  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-3 sm:grid-cols-2",
        tiers.length >= 4 ? "xl:grid-cols-4" : "lg:grid-cols-3",
        tiers.length === 1 && "mx-auto max-w-md lg:grid-cols-1",
        tiers.length === 2 && "mx-auto max-w-3xl lg:grid-cols-2",
      )}
    >
      {tiers.map((tier) => {
        const primary = tier.shared ?? tier.dedicated!;
        const featured = Boolean(tier.shared && isFeaturedPlan(tier.shared));
        const limited = primary.status === "LIMITED" || tier.dedicated?.status === "LIMITED";
        const free = (tier.shared?.priceNgn ?? tier.dedicated?.priceNgn ?? 0) === 0;
        const specs = tierSpecs(tier);

        return (
          <article
            key={tier.key}
            className={cn(
              "flex h-full min-w-0 flex-col rounded-xl border bg-card p-4 transition-colors",
              featured
                ? "border-brand/50"
                : "border-border-subtle hover:border-border/70",
              limited && "opacity-90",
            )}
          >
            <header className="flex min-w-0 items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="truncate text-sm font-medium text-text" title={tier.label}>
                    {tier.label}
                  </h3>
                  {featured && (
                    <span className="rounded-full bg-brand/10 px-2 py-0.5 text-[10px] font-medium text-brand">
                      Popular
                    </span>
                  )}
                  {limited && (
                    <span className="rounded-full bg-warning/10 px-2 py-0.5 text-[10px] font-medium text-warning">
                      Limited
                    </span>
                  )}
                  {free && (
                    <span className="rounded-full bg-surface px-2 py-0.5 text-[10px] font-medium text-text-muted">
                      Free
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-text-muted">Monthly plan</p>
              </div>
              <div className="shrink-0 text-right">
                {tier.shared && (
                  <p className="text-sm font-medium tabular-nums text-text">
                    {ngn(tier.shared.priceNgn)}
                    <span className="text-xs font-normal text-text-muted">/mo</span>
                  </p>
                )}
                {tier.dedicated && (
                  <p className="text-sm font-medium text-text">Contact us</p>
                )}
              </div>
            </header>

            <div className="mt-4 grid gap-2 border-t border-border-subtle pt-3 text-xs">
              {specs.map((spec, index) => (
                <div key={spec} className="flex items-center justify-between gap-3">
                  <span className="text-text-muted">
                    {index === 0 ? "CPU" : index === 1 ? "RAM" : "Storage"}
                  </span>
                  <span className="tabular-nums text-text">{spec}</span>
                </div>
              ))}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {tier.shared && (
                <span className="rounded-full bg-surface px-2 py-0.5 text-[10px] font-medium text-text-muted">
                  Shared cluster
                </span>
              )}
              {tier.dedicated && (
                <span className="rounded-full bg-surface px-2 py-0.5 text-[10px] font-medium text-text-muted">
                  Dedicated node
                </span>
              )}
            </div>

            <div className="mt-auto flex flex-col gap-2 pt-4">
              {tier.shared && (
                <Button asChild variant={featured && !limited ? "default" : "secondary"} className="w-full">
                  <a href={limited ? "/contact" : SIGNUP_URL}>
                    {limited ? "Ask for capacity" : free ? "Start free" : "Get shared"}
                  </a>
                </Button>
              )}
              {tier.dedicated && (
                <Button asChild variant="outline" className="w-full">
                  <a href="/contact">Coming soon</a>
                </Button>
              )}
            </div>
          </article>
        );
      })}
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
