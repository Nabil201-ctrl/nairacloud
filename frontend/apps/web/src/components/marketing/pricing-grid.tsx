import { Check } from "@phosphor-icons/react/dist/ssr";
import { Icon } from "@/components/shared/icon";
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
    "Guest SSH + browser console",
    "Domains & HTTPS",
  ];
}

/**
 * Pricing cards grouped by size tier. Each card shows shared (default) and
 * dedicated prices from the live catalog — every tier ships both ways.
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
  const hasDedicated = tiers.some((tier) => tier.dedicated);

  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5",
        tiers.length >= 4 ? "xl:grid-cols-4" : "lg:grid-cols-3",
        tiers.length === 1 && "mx-auto max-w-md lg:grid-cols-1",
        tiers.length === 2 && "mx-auto max-w-3xl lg:grid-cols-2",
      )}
    >
      {hasDedicated && (
        <div className="rounded-xl border border-warning/35 bg-warning/[0.07] px-4 py-3 mb-6 w-full">
          <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-warning/10 text-warning">
            <Icon name="clock" size="sm" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-warning">Dedicated nodes are not available yet</p>
            <p className="text-xs leading-relaxed text-warning">
              Our dedicated server fleet is still being set up. We&rsquo;re working on it — check back soon for
              dedicated node availability. Shared cluster plans are available to use now.
            </p>
          </div>
        </div>
      )}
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
                {ram(tier.ramMb)} · {tier.cpu} vCPU · {tier.storageGb} GB
              </p>
            </header>

            <div className="mt-5 space-y-3 border-t border-border pt-5">
              {tier.shared && (
                <div className="flex items-baseline justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-text-muted">Shared cluster</p>
                    <p className="text-[11px] text-text-muted">Shared IP · minimal caps</p>
                  </div>
                  <p className="shrink-0 font-mono text-xl font-medium tabular-nums text-text sm:text-2xl">
                    {ngn(tier.shared.priceNgn)}
                    <span className="text-xs font-normal text-text-muted">/mo</span>
                  </p>
                </div>
              )}
              {tier.dedicated && (
                <div className="flex items-baseline justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-text-muted">Dedicated node</p>
                    <p className="text-[11px] text-text-muted">Own IP · full caps</p>
                  </div>
                  <p className="shrink-0 font-mono text-xl font-medium tabular-nums text-text sm:text-2xl">
                    Contact us
                  </p>
                </div>
              )}
            </div>

            {!compact && (
              <ul className="mt-5 space-y-2.5">
                {specs.map((s) => (
                  <li key={s} className="flex items-start gap-2.5 text-sm text-text-secondary">
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-surface">
                      <Check weight="bold" className="h-2.5 w-2.5 text-accent" aria-hidden />
                    </span>
                    <span className="min-w-0 leading-snug">{s}</span>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-auto flex flex-col gap-2 pt-6">
              {tier.shared && (
                <Button asChild variant={featured && !limited ? "default" : "secondary"} className="w-full">
                  <a href={limited ? "/contact" : SIGNUP_URL}>
                    {limited ? "Ask for capacity" : free ? "Start free" : "Get shared"}
                  </a>
                </Button>
              )}
              {tier.dedicated && (
                <Button asChild variant="outline" className="w-full">
                  <a href={limited ? "/contact" : SIGNUP_URL}>
                    {free ? "Start free dedicated" : "Get dedicated"}
                  </a>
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
      <div className="border-t border-border bg-card p-4 sm:p-5">
        <p className="mb-2 text-xs font-medium text-text">What differs between shared and dedicated</p>
        <ul className="list-disc space-y-1 pl-5 text-xs text-text-secondary">
          <li>
            <strong>RAM, vCPU and disk</strong> are identical within a tier.
          </li>
          <li>
            <strong>Shared cluster:</strong> node&apos;s public IPv4 shared with other instances, SSH on a unique host
            port, websites hostname-routed via the node edge, read-only rootfs, multi-tenant (
            <code className="font-mono">minimal</code> caps).
          </li>
          <li>
            <strong>Dedicated node:</strong> your own routed public IPv4, SSH on port 22, websites direct on your IP
            (80/443), privileged workloads allowed, single-tenant (
            <code className="font-mono">full</code> caps).
          </li>
        </ul>
      </div>
    </div>
  );
}
