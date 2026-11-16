import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

/**
 * Auth is cookie-based (nc_access / nc_refresh / nc_csrf) and owned by the
 * backend. Middleware can only check whether the browser sent session cookies;
 * it cannot verify their signatures, expiry, revocation, or account status.
 *
 * Protected pages perform the authoritative check in requireActiveSession().
 * Do not redirect /login to /dashboard merely because cookies exist: stale or
 * expired cookies would then cause /dashboard -> /login -> /dashboard loops.
 */
export function middleware(request: NextRequest) {
  const accessToken = request.cookies.get("nc_access")?.value
  const refreshToken = request.cookies.get("nc_refresh")?.value
  const hasSessionCookies = Boolean(accessToken && refreshToken)
  const isProtected =
    request.nextUrl.pathname.startsWith("/dashboard") ||
    request.nextUrl.pathname.startsWith("/onboarding")

  // This is only an early presence check. The server-side session gate verifies
  // the actual session and redirects invalid/stale sessions to /login.
  if (!hasSessionCookies && isProtected) {
    const login = new URL("/login", request.url)
    login.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search)
    return NextResponse.redirect(login)
  }

  // Intentionally do not redirect auth pages based on cookie presence alone.
  // /login must remain reachable so users with stale cookies can sign in again.

  return NextResponse.next()
}

export const config = {
  matcher: ["/dashboard/:path*", "/onboarding/:path*", "/login", "/signup", "/signin"],
}
