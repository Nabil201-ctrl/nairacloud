import { createClient } from "@nairacloud/api-client";

let browser: ReturnType<typeof createClient> | null = null;

const isServer = typeof window === "undefined";

/**
 * Server side uses an absolute base URL (Node's fetch rejects relative URLs).
 * Browser side uses the same origin (proxied via Next.js rewrites) so
 * Set-Cookie from the API is stored for our domain and visible to middleware
 * on the next navigation.
 */
export function api(): ReturnType<typeof createClient> {
  if (isServer) {
    return createClient(process.env.NEXT_PUBLIC_API_URL ?? "");
  }
  if (!browser) {
    browser = createClient("");
  }
  return browser;
}
