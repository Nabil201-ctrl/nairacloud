import type { MetadataRoute } from "next"

import { siteConfig } from "@/lib/site"

/**
 * Public marketing pages remain crawlable. Account, authentication, dashboard,
 * onboarding and API endpoints are excluded from crawler discovery.
 *
 * This is a crawl directive, not an access-control mechanism: protected routes
 * must continue to enforce authentication in middleware and on the server.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/dashboard/",
        "/onboarding/",
        "/api/",
        "/v1/",
        "/login",
        "/signup",
        "/signin",
        "/signout",
        "/forgot-password",
        "/reset-password",
        "/verify-email",
        "/resend-verification",
        "/mfa/",
      ],
    },
    sitemap: new URL("/sitemap.xml", siteConfig.url).toString(),
    host: siteConfig.url,
  }
}
