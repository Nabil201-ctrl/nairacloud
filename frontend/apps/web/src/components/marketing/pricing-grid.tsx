import { Button, cn } from "@nairacloud/ui";
import { groupPlansByTier, type Plan, type PlanTier } from "@/lib/public";
import { ngn } from "@/lib/plans";
import { SIGNUP_URL } from "@/lib/site";

export function isFeaturedPlan(p: Plan): boolean {
  return p.slug === "starter" || p.name.toLowerCase() === "starter";
}

const ram = (mb: number) => (mb >= 1024 ? `${(mb / 1024).toFixed(mb % 1024 === 0 ? 0 : 1)} GB` : `${mb} MB`);

function tierSpecs(tier: PlanTier, plan: Plan) {
  const buildStorage = plan.buildArtifactStorageGb ?? 0;
  const objectStorage = plan.objectStorageGb ?? 0;
  const allocatedStorage = buildStorage + objectStorage;
  const hasSplit = buildStorage >= 0 && objectStorage >= 0 && allocatedStorage > 0 && allocatedStorage <= tier.storageGb;
  return [
    { label: "CPU", value: `${tier.cpu} vCPU` },
    { label: "RAM", value: ram(tier.ramMb) },
    { label: "Total storage", value: `${tier.storageGb} GB` },
    ...(hasSplit ? [
      { label: "Build artifacts", value: `${buildStorage} GB` },
      { label: "Object storage", value: `${objectStorage} GB` },
      { label: "Remaining disk", value: `${tier.storageGb - allocatedStorage} GB` },
    ] : []),
  ];
}

/** Compact, information-first plan cards matching the instance order flow. */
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
  // Only show plans customers can order today. Dedicated-only tiers are
  // intentionally omitted until dedicated provisioning is available.
  const tiers = groupPlansByTier(plans)
    .filter((tier) => Boolean(tier.shared))
    .slice(0, limit ?? undefined);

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
        const plan = tier.shared!;
        const featured = isFeaturedPlan(plan);
        const limited = plan.status === "LIMITED";
        const free = plan.priceNgn === 0;
        const specs = tierSpecs(tier, plan);

        return (
          <article
            key={tier.key}
            className={cn(
              "flex h-full min-w-0 flex-col rounded-xl border bg-card p-4 transition-colors",
              featured ? "border-brand/50" : "border-border-subtle hover:border-border/70",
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
                <p className="mt-1 text-xs text-text-muted">Shared instance · Monthly</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm font-medium tabular-nums text-text">
                  {ngn(plan.priceNgn)}
                  <span className="text-xs font-normal text-text-muted">/mo</span>
                </p>
              </div>
            </header>

            <div className="mt-4 grid gap-2 border-t border-border-subtle pt-3 text-xs">
              {specs.map(({ label, value }) => (
                <div key={label} className="flex items-center justify-between gap-3">
                  <span className="text-text-muted">
                    {label}
                  </span>
                  <span className="tabular-nums text-text">{value}</span>
                </div>
              ))}
            </div>

            <div className="mt-auto pt-4">
              <Button asChild variant={featured && !limited ? "default" : "secondary"} className="w-full">
                <a href={limited ? "/contact" : SIGNUP_URL}>
                  {limited ? "Ask for capacity" : free ? "Start free" : "Choose plan"}
                </a>
              </Button>
            </div>
          </article>
        );
      })}
    </div>
  );
}

/** Shared vs dedicated comparison table retained for future availability. */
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
