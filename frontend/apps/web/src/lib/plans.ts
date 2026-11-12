/**
 * Published plan catalog, in naira per month.
 *
 * The running site reads live plans from the API (`Plan.priceNgn`); this is
 * the single source for the plans quoted in the marketing mockups, so a price
 * or spec change is one edit instead of several. Keep it in step with the
 * seeded plans in the backend and with PRD.md.
 *
 * Naira is the anchor. Dollar prices are derived from these, never the other
 * way round — see NAIRA_PER_USD.
 */
export const PLAN_CATALOG = {
  free: { name: "FREE", priceNgn: 0, cpu: 0.5, ramMb: 512, storageGb: 10 },
  starter: { name: "STARTER", priceNgn: 3_500, cpu: 1, ramMb: 1_024, storageGb: 20 },
  basic: { name: "BASIC", priceNgn: 6_000, cpu: 2, ramMb: 2_048, storageGb: 40 },
  standard: { name: "STANDARD", priceNgn: 13_000, cpu: 4, ramMb: 4_096, storageGb: 80 },
  pro: { name: "PRO", priceNgn: 19_000, cpu: 4, ramMb: 8_192, storageGb: 100 },
} as const;

export type PlanKey = keyof typeof PLAN_CATALOG;

export const PLAN_NAIRA = {
  free: PLAN_CATALOG.free.priceNgn,
  starter: PLAN_CATALOG.starter.priceNgn,
  basic: PLAN_CATALOG.basic.priceNgn,
  standard: PLAN_CATALOG.standard.priceNgn,
  pro: PLAN_CATALOG.pro.priceNgn,
} as const;

/** `1 vCPU · 1 GB RAM · 20 GB NVMe` — the spec line shown on pricing cards and mocks. */
export function planSpecLine(plan: PlanKey): string {
  const { cpu, ramMb, storageGb } = PLAN_CATALOG[plan];
  const ram = ramMb >= 1_024 ? `${ramMb / 1_024} GB` : `${ramMb} MB`;
  return `${cpu} vCPU · ${ram} RAM · ${storageGb} GB NVMe`;
}

/**
 * Market USD -> NGN rate used when we quote a dollar price.
 *
 * Checked 2026-10-18 against two independent sources (exchangerate-api 1332.35,
 * fawazahmed0 1331.90). Because naira is the anchor, a dollar price is
 * `naira / NAIRA_PER_USD`, not a number we set ourselves.
 */
export const NAIRA_PER_USD = 1_332;

/** `$2.63` — two decimals, matching how the dashboard renders dollar amounts. */
export function usd(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

/** `₦3,500.00` — the format the invoice and checkout mockups use. */
export function ngn(amount: number): string {
  return `₦${amount.toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
