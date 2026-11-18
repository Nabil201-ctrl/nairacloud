export const LOGIN_URL = "/login"
export const SIGNUP_URL = "/signup"

export const WEB_URL = process.env.NEXT_PUBLIC_WEB_URL ?? "https://www.nairacloud.xyz"

/** Site-wide constants. Swap URLs here, not in components. */
export const siteConfig = {
  name: "NairaCloud",
  /** The company NairaCloud operates under. */
  operator: "NairaCloud",
  /** Hero line — the brand personality. */
  tagline: "Build, deploy and run your apps on one lightweight developer cloud.",
  positioning: "Linux instances for builders, priced in naira",
  description:
    "Launch Linux instances in minutes, or migrate an existing server onto NairaCloud. SSH in, attach a domain, pay in NGN with Paystack.",
  /** Search terms the site is written around — used for the keywords meta tag. */
  keywords: [
    "NairaCloud",
    "nairacloud",
    "VPS Nigeria",
    "cloud server Nigeria",
    "Linux instances",
    "server migration Nigeria",
    "migrate VPS",
    "Paystack",
    "NGN billing",
    "developer cloud",
    "hosting Nigeria",
  ],
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.nairacloud.xyz",
  /** Example instance address shown in docs, e.g. web-01.192.0.2.1.sslip.io. */
  deployDomain: "nairacloud.xyz",
  /** Every "get started" CTA goes here. */
  waitlistUrl: "/dashboard/instances/new",
  emails: {
    hello: "hello@nairacloud.xyz",
    sales: "sales@nairacloud.xyz",
    support: "support@nairacloud.xyz",
  },
} as const
