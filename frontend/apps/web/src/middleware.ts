import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

/** Auth is cookie-based (nc_access / nc_refresh / nc_csrf) owned by the backend.
 *
 *  Cookie *presence* alone is not proof of a session: the cookies deliberately
 *  outlive the access JWT, and a refresh token can expire or be revoked. If we
 *  redirect /login -> /dashboard on presence alone, a dead cookie pair creates
 *  an infinite loop:
 *
 *      /dashboard (middleware passes) -> layout /v1/auth/me 401 -> /login
 *      /login (middleware sees cookies) -> /dashboard -> ...
 *
 *  Auth pages therefore validate the cookie pair against /v1/auth/me before
 *  trusting it. When the pair is dead, the response expires it (host-only and
 *  domain variants) so the login page can actually render. httpOnly cookies
 *  cannot be cleared from client JS, so this must happen server-side.
 */

const API_URL = (() => {
  const configured = process.env.NEXT_PUBLIC_API_URL || process.env.API_URL || ""
  const base = /^https?:\/\//.test(configured) ? configured : "https://api.nairacloud.xyz"
  return base.replace(/\/+$/, "")
})()

const ACCESS_COOKIE = process.env.COOKIE_ACCESS || "nc_access"
const REFRESH_COOKIE = process.env.COOKIE_REFRESH || "nc_refresh"
const CSRF_COOKIE = process.env.COOKIE_CSRF || "nc_csrf"
const AUTH_COOKIES = Array.from(new Set([ACCESS_COOKIE, REFRESH_COOKIE, CSRF_COOKIE]))

const SESSION_CHECK_TIMEOUT_MS = 5_000
const DEFAULT_REDIRECT = "/dashboard"

type SessionState = "active" | "inactive" | "unknown"

/** /v1/auth/me accepts a live access token *or* an unrevoked refresh token, so
 *  an expired 15-minute access JWT does not log the user out. */
async function readSessionState(request: NextRequest): Promise<SessionState> {
  const cookie = request.headers.get("cookie")
  if (!cookie) return "inactive"

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), SESSION_CHECK_TIMEOUT_MS)
  try {
    const res = await fetch(`${API_URL}/v1/auth/me`, {
      headers: { cookie, accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    })
    if (res.status === 401 || res.status === 403) return "inactive"
    if (!res.ok) return "unknown" // 5xx/timeout: do not log the user out
    // Guard against a proxy/WAF returning 200 HTML for an API URL.
    const body = (await res.json().catch(() => null)) as
      | { success?: boolean; data?: { status?: string } | null }
      | null
    if (!body || body.success !== true || !body.data) return "unknown"
    return "active"
  } catch {
    return "unknown"
  } finally {
    clearTimeout(timeout)
  }
}

/** A stale host-only cookie plus a newer Domain=.nairacloud.xyz cookie are both
 *  sent for the same name. Different parsers pick different values, which makes
 *  the middleware and the dashboard layout disagree about the session. Such an
 *  ambiguous pair can never be trusted, so treat it as invalid. */
function hasDuplicateAuthCookies(cookieHeader: string | null): boolean {
  if (!cookieHeader) return false
  const counts = new Map<string, number>()
  for (const pair of cookieHeader.split(";")) {
    const separator = pair.indexOf("=")
    const name = (separator === -1 ? pair : pair.slice(0, separator)).trim()
    if (!AUTH_COOKIES.includes(name)) continue
    counts.set(name, (counts.get(name) ?? 0) + 1)
    if ((counts.get(name) ?? 0) > 1) return true
  }
  return false
}

function cookieDomains(request: NextRequest): Array<string | undefined> {
  const hostname = request.nextUrl.hostname.toLowerCase()
  const domains = new Set<string | undefined>([undefined]) // host-only cookie

  const configured = process.env.COOKIE_DOMAIN?.trim().replace(/^\./, "")
  if (configured) domains.add(configured)

  const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) || hostname.includes(":")
  if (hostname && hostname !== "localhost" && !isIp) {
    domains.add(hostname) // Domain=<exact host>
    const labels = hostname.split(".")
    if (labels.length >= 3) domains.add(labels.slice(-2).join(".")) // www.example.com -> example.com
  }

  return [...domains]
}

/** Expire every auth cookie variant. Browsers only delete a cookie when the
 *  name, path *and* domain match, and a host-only cookie is distinct from a
 *  Domain= cookie with the same name. */
function expireAuthCookies(request: NextRequest, response: NextResponse): NextResponse {
  const secure = request.nextUrl.protocol === "https:" ? "; Secure" : ""
  for (const name of AUTH_COOKIES) {
    for (const domain of cookieDomains(request)) {
      const domainAttr = domain ? `; Domain=${domain}` : ""
      response.headers.append(
        "set-cookie",
        `${name}=; Path=/${domainAttr}; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT${secure}`,
      )
    }
  }
  return response
}

/** Only allow same-origin paths, and never bounce back to an auth page. */
function safeNext(request: NextRequest): string {
  const next = request.nextUrl.searchParams.get("next")
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return DEFAULT_REDIRECT
  }
  if (next === "/login" || next.startsWith("/login?") || next === "/signup" || next === "/signin") {
    return DEFAULT_REDIRECT
  }
  return next
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  const isProtected = pathname.startsWith("/dashboard") || pathname.startsWith("/onboarding")
  const isAuthPage = pathname === "/login" || pathname === "/signup" || pathname === "/signin"

  if (!isProtected && !isAuthPage) return NextResponse.next()

  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value
  const hasSession = Boolean(accessToken && refreshToken)
  const hasAnyAuthCookie = Boolean(
    accessToken || refreshToken || request.cookies.get(CSRF_COOKIE)?.value,
  )
  const ambiguous = hasDuplicateAuthCookies(request.headers.get("cookie"))

  if (isProtected && (!hasSession || ambiguous)) {
    const login = new URL("/login", request.url)
    login.searchParams.set("next", pathname + search)
    const response = NextResponse.redirect(login)
    return hasAnyAuthCookie ? expireAuthCookies(request, response) : response
  }

  if (isAuthPage) {
    // Partial or duplicated cookies are never a usable session.
    if (!hasSession || ambiguous) {
      return hasAnyAuthCookie ? expireAuthCookies(request, NextResponse.next()) : NextResponse.next()
    }

    const state = await readSessionState(request)
    if (state === "active") {
      return NextResponse.redirect(new URL(safeNext(request), request.url))
    }
    if (state === "inactive") {
      return expireAuthCookies(request, NextResponse.next())
    }
    // API unreachable: render the login page instead of redirecting forever.
    return NextResponse.next()
  }

  // Protected route with a full cookie pair. The dashboard/onboarding layout
  // performs the authoritative check; if it rejects, /login now clears the
  // dead pair before rendering.
  return NextResponse.next()
}

export const config = {
  matcher: ["/dashboard/:path*", "/onboarding/:path*", "/login", "/signup", "/signin"],
}
