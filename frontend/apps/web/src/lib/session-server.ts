import { cookies } from "next/headers"
import { redirect } from "next/navigation"

const API_URL =
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.API_URL ||
  (process.env.NODE_ENV === "development"
    ? ""
    : "https://api.nairacloud.xyz")

export type SessionUser = {
  id: string
  email: string
  status?: string
  onboardingComplete?: boolean
}

/**
 * Server-side session gate for the app shell. Reads the auth cookies, asks the
 * API who they belong to, and bounces unverified/inactive sessions before any
 * protected UI renders. This is the backstop for stale cookies: the client
 * `SessionWarmup` cannot stop a server render that already happened.
 */
export async function requireActiveSession(): Promise<SessionUser> {
  const cookieStore = await cookies()
  const cookieHeader = cookieStore
    .getAll()
    .map((c) => `${c.name}=${c.value}`)
    .join("; ")

  const res = await fetch(`${API_URL}/v1/auth/me`, {
    headers: { cookie: cookieHeader, accept: "application/json" },
    cache: "no-store",
  }).catch(() => null)

  if (!res || !res.ok) redirect("/login")

  const body = (await res.json().catch(() => null)) as
    | { data?: SessionUser }
    | SessionUser
    | null
  const user = (body && "data" in body ? body.data : body) as SessionUser | null

  if (!user) redirect("/login")
  if (user.status === "PENDING_VERIFICATION") redirect("/verify-email")
  if (user.status && user.status !== "ACTIVE") redirect("/login")

  return user
}
