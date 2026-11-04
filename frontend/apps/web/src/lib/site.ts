export const LOGIN_URL = "/login"
export const SIGNUP_URL = "/signup"

export const WEB_URL = process.env.NEXT_PUBLIC_WEB_URL ?? "https://www.nairacloud.xyz"

/** Site-wide constants. Swap URLs here, not in components. */
export const siteConfig = {
  name: "NairaCloud",
  /** The company NairaCloud operates under. */
  operator: "NairaCloud",
  /** Hero line — the brand personality. */
  tagline: "Cloud compute in Nigeria, priced in Naira.",
  positioning: "Virtual private servers for developers and businesses",
  description:
    "Deploy virtual private servers on demand. Pick a plan, choose an image and region, add your SSH key, and your instance is ready in minutes. Billing in NGN via Paystack.",
  /** Search terms the site is written around — used for the keywords meta tag. */
  keywords: [
    "NairaCloud",
    "nairacloud",
    "VPS Nigeria",
    "cloud server",
    "virtual private server",
    "Paystack",
    "NGN billing",
    "developer cloud",
    "PaaS Africa",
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
