import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

/** Auth is cookie-based (nc_access / nc_refresh / nc_csrf) owned by the backend.
 *  Dashboard routes require a session — redirect unauthenticated requests to /login
 *  before any server component calls the API and crashes into the error boundary.
 */
export function middleware(request: NextRequest) {
  const accessToken = request.cookies.get("nc_access")?.value
  const isDashboard = request.nextUrl.pathname.startsWith("/dashboard")
  const isAuthPage =
    request.nextUrl.pathname === "/login" ||
    request.nextUrl.pathname === "/signup" ||
    request.nextUrl.pathname === "/signin"

  if (!accessToken && isDashboard) {
    return NextResponse.redirect(new URL("/login", request.url))
  }

  if (accessToken && isAuthPage) {
    return NextResponse.redirect(new URL("/dashboard", request.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: ["/dashboard/:path*", "/login", "/signup", "/signin"],
}
