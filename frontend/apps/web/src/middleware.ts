import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

/** Auth is cookie-based (nc_access / nc_refresh / nc_csrf) owned by the backend.
 *  Dashboard routes require a session — redirect unauthenticated requests to /login
 *  before any server component calls the API and crashes into the error boundary.
 *
 *  Require both access + refresh to treat the browser as signed in. Access alone
 *  can be a dead JWT (cookie maxAge tracks the 7d refresh session while the JWT
 *  inside expires in 15m); bouncing /login → /dashboard on access alone traps
 *  users in a shell that 401s every /v1/instances call.
 */
export function middleware(request: NextRequest) {
  const accessToken = request.cookies.get("nc_access")?.value
  const refreshToken = request.cookies.get("nc_refresh")?.value
  const hasSession = Boolean(accessToken && refreshToken)
  const isProtected =
    request.nextUrl.pathname.startsWith("/dashboard") ||
    request.nextUrl.pathname.startsWith("/onboarding")
  const isAuthPage =
    request.nextUrl.pathname === "/login" ||
    request.nextUrl.pathname === "/signup" ||
    request.nextUrl.pathname === "/signin"

  if (!hasSession && isProtected) {
    const login = new URL("/login", request.url)
    login.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search)
    return NextResponse.redirect(login)
  }

  if (hasSession && isAuthPage) {
    return NextResponse.redirect(new URL("/dashboard", request.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: ["/dashboard/:path*", "/onboarding/:path*", "/login", "/signup", "/signin"],
}
