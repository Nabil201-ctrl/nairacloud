import { cookies } from "next/headers";

export type SessionUser = {
  id: string;
  email: string;
  name: string | null;
  role: "CUSTOMER" | "SUPPORT" | "ADMIN";
  status: "PENDING_VERIFICATION" | "ACTIVE" | "SUSPENDED" | "DELETED";
  orgId?: string;
  twoFactorEnabled?: boolean;
  /** True when the customer already finished (or can skip) the SSH-key wizard. */
  onboardingComplete?: boolean;
};

/**
 * Dev-only auth bypass for previewing the dashboard UI without a backend.
 * Enabled with NC_DEV_BYPASS=1 (or DEV_BYPASS=1) and never active in production builds.
 */
const BYPASS_FLAG = process.env.NC_DEV_BYPASS ?? process.env.DEV_BYPASS;
export const DEV_BYPASS = process.env.NODE_ENV !== "production" && BYPASS_FLAG === "1";

export function isDevBypass(): boolean {
  return DEV_BYPASS;
}

export const DEV_USER: SessionUser = {
  id: "dev-bypass",
  email: "dev@nairacloud.test",
  name: "Dev Preview",
  role: "CUSTOMER",
  status: "ACTIVE",
};

/** Server-only: forward httpOnly session cookies to GET /v1/auth/me. */
export async function getSessionUser(): Promise<SessionUser | null> {
  if (DEV_BYPASS) return { ...DEV_USER, onboardingComplete: true };
  const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000";
  const jar = cookies().toString();
  try {
    const res = await fetch(`${base}/v1/auth/me`, {
      headers: { cookie: jar },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { success: boolean; data?: SessionUser };
    return body.success ? (body.data ?? null) : null;
  } catch {
    return null;
  }
}
