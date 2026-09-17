import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const PUBLIC = ["/", "/pricing", "/status", "/docs", "/terms", "/privacy", "/aup"];
const AUTH = ["/login", "/signup"];

/**
 * Edge wall = session presence only (httpOnly cookies are opaque here).
 * Verification (PENDING_VERIFICATION) + onboarding + role gates run
 * server-side in layouts via GET /v1/auth/me — see dashboard/layout.tsx.
 */
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/_next") || pathname.includes(".")) return NextResponse.next();
  const authed = Boolean(req.cookies.get("nc_access"));

  if (AUTH.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    if (authed) return NextResponse.redirect(new URL("/dashboard", req.url));
    return NextResponse.next();
  }
  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return NextResponse.next();
  // Verify page stays reachable without a session (backend enforces the OTP).
  if (pathname === "/verify-email" || pathname === "/forgot-password" || pathname === "/reset-password") return NextResponse.next();
  if (
    !authed &&
    (pathname.startsWith("/dashboard") ||
      pathname.startsWith("/onboarding") ||
      pathname.startsWith("/billing"))
  ) {
    return NextResponse.redirect(new URL("/login", req.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
