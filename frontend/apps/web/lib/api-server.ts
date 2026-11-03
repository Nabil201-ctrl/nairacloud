import { createClient } from "@nairacloud/api-client";
import { cookies } from "next/headers";

/**
 * Server-side API client that forwards the incoming request's session
 * cookies (nc_access, nc_refresh, nc_csrf) to the backend API.
 * Use this in Server Components and Route Handlers; browser code should
 * use api() from @/lib/api instead.
 */
export function apiServer(): ReturnType<typeof createClient> {
  const base = process.env.NEXT_PUBLIC_API_URL ?? "";
  const jar = cookies().toString();
  return createClient(base, { headers: { cookie: jar } });
}
