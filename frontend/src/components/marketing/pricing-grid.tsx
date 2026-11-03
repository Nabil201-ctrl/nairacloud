import Link from "next/link"
import { Check } from "@/components/marketing/icons"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { Plan } from "@/features/plans/plans"
import { SIGNUP_URL } from "@/lib/site"

export function isFeaturedPlan(p: Plan): boolean {
  return p.slug === "starter" || p.name.toLowerCase() === "starter"
}

const ram = (mb: number) => (mb >= 1024 ? `${mb / 1024} GB` : `${mb} MB`)

const COLS: Record<number, string> = {
  1: "lg:grid-cols-1",
  2: "lg:grid-cols-2",
  3: "lg:grid-cols-3",
  4: "lg:grid-cols-4",
  5: "lg:grid-cols-3 xl:grid-cols-5",
}

export function PricingGrid({ plans }: { plans: Plan[] }) {
  return (
    <div className={cn("grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2", COLS[plans.length] ?? "lg:grid-cols-4")}>
      {plans.map((p) => {
        const featured = isFeaturedPlan(p)
        const limited = p.status === "LIMITED"
        const specs = [
          `${p.cpu} vCPU ${p.cpu === 1 ? "core" : "cores"}`,
          `${ram(p.ramMb)} memory`,
          `${p.storageGb} GB NVMe storage`,
          ...(p.includedActiveUsers
            ? [`${p.includedActiveUsers.toLocaleString("en-US")} active users included`]
            : []),
          ...(p.includedTrafficGb
            ? [`${p.includedTrafficGb.toLocaleString("en-US")} GB traffic included`]
            : []),
          "Root SSH access",
        ]
        return (
          <article key={p.id} className={cn("relative flex flex-col", featured ? "bg-muted/50" : "bg-card")}>
            {featured && <span aria-hidden className="absolute inset-x-0 top-0 h-px bg-brand" />}

            <header className="border-b border-border p-6">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-medium text-foreground">{p.name.charAt(0) + p.name.slice(1).toLowerCase()}</h3>
                {featured && <span className="rounded-md bg-brand/10 px-2 py-0.5 text-[12px] text-brand-ink">Most popular</span>}
                {limited && <span className="rounded-md bg-amber-500/10 px-2 py-0.5 text-[12px] text-amber-500">Limited</span>}
              </div>
              {p.description && <p className="mt-2 text-sm text-muted-foreground">{p.description}</p>}
            </header>

            <div className="border-b border-border p-6">
              <p className="flex items-baseline gap-1.5">
                <span className="font-mono text-4xl font-medium tracking-tight text-foreground">₦{Math.round(p.priceNgn).toLocaleString("en-NG")}</span>
                <span className="text-sm text-muted-foreground">/month</span>
              </p>
              <Link href={SIGNUP_URL} className={cn(buttonVariants({ variant: featured && !limited ? "default" : "secondary" }), "mt-6 w-full")}>
                Sign up
              </Link>
            </div>

            <ul className="flex-1 divide-y divide-border/60">
              {specs.map((s) => (
                <li key={s} className="flex items-center gap-3 px-6 py-3.5 text-sm text-foreground/70">
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-muted">
                    <Check weight="bold" className="h-2.5 w-2.5 text-muted-foreground" aria-hidden />
                  </span>
                  {s}
                </li>
              ))}
            </ul>
          </article>
        )
      })}
    </div>
  )
}
