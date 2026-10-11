import { createClient } from "@nairacloud/api-client";

let browser: ReturnType<typeof createClient> | null = null;

/**
 * Browser singleton. Requests go to the same origin (proxied via Next.js
 * rewrites) so Set-Cookie from the API is stored for our domain and visible
 * to middleware on the next navigation.
 */
export function api(): ReturnType<typeof createClient> {
  if (!browser) {
    browser = createClient("");
  }
  return browser;
}
