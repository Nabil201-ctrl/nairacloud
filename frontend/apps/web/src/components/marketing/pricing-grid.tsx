import { Check } from "@phosphor-icons/react/dist/ssr";
import { Button, cn } from "@nairacloud/ui";
import type { Plan } from "@/lib/public";
import { SIGNUP_URL } from "@/lib/site";

export function isFeaturedPlan(p: Plan): boolean {
  return p.slug === "starter" || p.name.toLowerCase() === "starter";
}

const ram = (mb: number) => (mb >= 1024 ? `${(mb / 1024).toFixed(mb % 1024 === 0 ? 0 : 1)} GB` : `${mb} MB`);

function planSpecs(p: Plan): string[] {
  return [
    `${p.cpu} vCPU`,
    `${ram(p.ramMb)} RAM`,
    `${p.storageGb} GB storage`,
    ...(p.includedActiveUsers
      ? [`${p.includedActiveUsers.toLocaleString("en-NG")} active users included`]
      : []),
    ...(p.includedTrafficGb
      ? [`${p.includedTrafficGb.toLocaleString("en-NG")} GB traffic included`]
      : []),
    "Guest SSH + browser console",
    "Domains & HTTPS",
  ];
}

/** Spaced plan cards for the home teaser and `/pricing`. */
export function PricingGrid({ plans, compact = false }: { plans: Plan[]; compact?: boolean }) {
  const list = [...plans].sort((a, b) => a.sortOrder - b.sortOrder || a.priceNgn - b.priceNgn);

  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5",
        list.length >= 4 ? "xl:grid-cols-4" : "lg:grid-cols-3",
        list.length === 1 && "mx-auto max-w-md lg:grid-cols-1",
        list.length === 2 && "mx-auto max-w-3xl lg:grid-cols-2",
      )}
    >
      {list.map((p) => {
        const featured = isFeaturedPlan(p);
        const limited = p.status === "LIMITED";
        const free = p.priceNgn === 0;
        const specs = planSpecs(p);

        return (
          <article
            key={p.id}
            className={cn(
              "relative flex h-full flex-col overflow-hidden rounded-2xl border bg-card p-5 transition-shadow sm:p-6",
              featured
                ? "border-accent/50 bg-main ring-1 ring-accent/25 lg:-translate-y-1 lg:shadow-lg"
                : "border-border hover:border-border/80",
              limited && "opacity-90",
            )}
          >
            {featured && (
              <span className="absolute inset-x-0 top-0 h-1 bg-accent" aria-hidden />
            )}

            <header className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="truncate text-base font-medium tracking-tight text-text sm:text-lg">
                  {p.name}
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
              <div className="mt-2 flex flex-wrap gap-1.5">
                <span className="rounded-md bg-surface px-2 py-0.5 text-[11px] text-text-muted">
                  {p.dedicated ? "Dedicated" : "Shared"}
                </span>
                {p.networkMode === "routed" && (
                  <span className="rounded-md bg-surface px-2 py-0.5 text-[11px] text-text-muted">
                    Dedicated IP
                  </span>
                )}
              </div>
              {p.description && !compact && (
                <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-text-muted">{p.description}</p>
              )}
            </header>

            <div className="mt-5 border-t border-border pt-5">
              <p className="flex items-baseline gap-1.5">
                <span className="font-mono text-3xl font-medium tracking-tight text-text sm:text-4xl">
                  ₦{Math.round(p.priceNgn).toLocaleString("en-NG")}
                </span>
                <span className="text-sm text-text-muted">/mo</span>
              </p>
            </div>

            <ul className={cn("mt-5 space-y-2.5", compact && "mt-4 space-y-2")}>
              {specs.map((s) => (
                <li key={s} className="flex items-start gap-2.5 text-sm text-text-secondary">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-surface">
                    <Check weight="bold" className="h-2.5 w-2.5 text-accent" aria-hidden />
                  </span>
                  <span className="min-w-0 leading-snug">{s}</span>
                </li>
              ))}
            </ul>

            <div className="mt-auto pt-6">
              <Button asChild variant={featured && !limited ? "default" : "secondary"} className="w-full">
                <a href={limited ? "/contact" : SIGNUP_URL}>
                  {limited ? "Ask for capacity" : free ? "Start free" : "Get started"}
                </a>
              </Button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
