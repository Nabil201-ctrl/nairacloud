import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Edge can only fail-closed on session presence. Role=ADMIN is enforced
// server-side per page via GET /v1/auth/me (see SOURCE_OF_TRUTH §7).
export function middleware(req: NextRequest) {
  if (req.nextUrl.pathname.startsWith("/_next") || req.nextUrl.pathname.includes(".")) return NextResponse.next();
  if (!req.cookies.get("nc_access")) {
    const login = new URL("/login", process.env.NEXT_PUBLIC_WEB_URL ?? "http://localhost:3001");
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
