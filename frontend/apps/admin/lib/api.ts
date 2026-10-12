import { createClient } from "@nairacloud/api-client";

let browser: ReturnType<typeof createClient> | null = null;

export function api(): ReturnType<typeof createClient> {
  if (!browser) {
    browser = createClient("");
  }
  return browser;
}