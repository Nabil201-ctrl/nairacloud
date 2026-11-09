/**
 * Published plan prices, in naira per month.
 *
 * The running site reads prices from the API (`Plan.priceNgn`); this list is
 * the single source for the numbers quoted in the marketing mockups, so a
 * price change is one edit instead of five. Keep it in step with the seeded
 * plans in the backend and with PRD.md.
 *
 * Naira is the anchor. Dollar prices are derived from these, never the other
 * way round — see NAIRA_PER_USD.
 */
export const PLAN_NAIRA = {
  free: 0,
  starter: 3_500,
  basic: 7_000,
  standard: 14_000,
  pro: 28_000,
} as const;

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
