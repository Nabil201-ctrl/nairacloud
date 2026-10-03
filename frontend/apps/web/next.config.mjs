import { withPostHogConfig } from "@posthog/nextjs-config";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: 'standalone',
  // Required for instrumentation.ts on Next.js 14.x
  experimental: { instrumentationHook: true },
  async headers() {
    // PostHog lazy-loads exception-autocapture, surveys, tracing-headers, and remote config
    // from us-assets.i.posthog.com; without these hosts script-src blocks them in production.
    const posthogScript = "https://us-assets.i.posthog.com https://us.i.posthog.com";
    const scriptSrc = [
      "'self'",
      "'unsafe-inline'",
      process.env.NODE_ENV === "development" ? "'unsafe-eval'" : "",
      "https://js.paystack.co",
      "https://cdn.jsdelivr.net",
      posthogScript,
    ]
      .filter(Boolean)
      .join(" ");
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              `script-src ${scriptSrc}`,
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "font-src 'self' data: https://fonts.gstatic.com",
              "img-src 'self' data: https:",
              "connect-src 'self' http://localhost:3000 http://localhost:3002 https://api.nairacloud.xyz wss://api.nairacloud.xyz https://bot.nairacloud.xyz https://us.i.posthog.com https://us-assets.i.posthog.com https:",
              "frame-src https://js.paystack.co https://checkout.paystack.com https://bot.nairacloud.xyz",
            ].join("; "),
          },
        ],
      },
    ];
  },
};

const personalApiKey = process.env.POSTHOG_PERSONAL_API_KEY;
const projectId = process.env.POSTHOG_PROJECT_ID ?? "636902";

export default personalApiKey
  ? withPostHogConfig(nextConfig, {
      personalApiKey,
      projectId,
      host: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com",
      sourcemaps: {
        enabled: process.env.NODE_ENV === "production",
        deleteAfterUpload: true,
      },
    })
  : nextConfig;
