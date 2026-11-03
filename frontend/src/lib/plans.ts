import type { Plan } from "@/features/plans/plans"

export const PLAN_NAIRA = {
  free: 0,
  starter: 3_500,
  basic: 7_000,
  standard: 14_000,
  pro: 28_000,
} as const

export const NAIRA_PER_USD = 1_332

export function usd(amount: number): string {
  return `$${amount.toFixed(2)}`
}

export const formatUsd = usd

export function ngn(amount: number): string {
  return `₦${amount.toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export function formatNaira(amount: number): string {
  return `₦${amount.toLocaleString("en-NG", { maximumFractionDigits: 0 })}`
}

export async function getPlans(): Promise<Plan[] | null> {
  const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000"
  try {
    const res = await fetch(`${base}/v1/plans`, { next: { revalidate: 300 } })
    if (!res.ok) return null
    const body = (await res.json()) as { success: boolean; data?: Plan[] }
    return body.success ? (body.data ?? null) : null
  } catch {
    return null
  }
}
