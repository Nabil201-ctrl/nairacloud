import { withSentryConfig } from "@sentry/nextjs";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: 'standalone',
  // Workspace installs may omit eslint; don't fail production builds on that.
  eslint: { ignoreDuringBuilds: true },
  // Shared workspace packages ship TypeScript source.
  transpilePackages: ["@nairacloud/ui", "@nairacloud/api-client"],
  // Required for instrumentation.ts on Next.js 14.x
  experimental: {
    instrumentationHook: true,
    // Phosphor ships one barrel of ~9k modules; without this every page compiles all of them.
    optimizePackageImports: ["@phosphor-icons/react", "@phosphor-icons/react/dist/ssr"],
  },
  async rewrites() {
    const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000";
    return [
      { source: "/v1/:path*", destination: `${api}/v1/:path*` },
      { source: "/ws/:path*", destination: `${api}/ws/:path*` },
    ];
  },
  async redirects() {
    // The legal markdown links to /legal/<doc>; the site serves them at top-level routes.
    return [
      { source: "/legal/terms", destination: "/terms", permanent: true },
      { source: "/legal/privacy", destination: "/privacy", permanent: true },
      { source: "/legal/cookies", destination: "/cookies", permanent: true },
      { source: "/legal/acceptable-use", destination: "/aup", permanent: true },
      { source: "/legal/dpa", destination: "/dpa", permanent: true },
      { source: "/legal/history", destination: "/terms", permanent: false },
    ];
  },
  async headers() {
    // blob: is required for Sentry Session Replay / browserProfiling workers.
    // worker-src is authoritative; child-src + script-src blob cover older browsers
    // that fall back to those directives when worker-src is absent.
    const scriptSrc = [
      "'self'",
      "'unsafe-inline'",
      process.env.NODE_ENV === "development" ? "'unsafe-eval'" : "",
      "blob:",
      "https://challenges.cloudflare.com",
      "https://js.paystack.co",
      "https://cdn.jsdelivr.net",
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
              "connect-src 'self' http://localhost:3000 http://localhost:3002 https://api.nairacloud.xyz wss://api.nairacloud.xyz https://bot.nairacloud.xyz https://*.ingest.sentry.io https://*.ingest.us.sentry.io https:",
              "worker-src 'self' blob:",
              "child-src 'self' blob:",
              "frame-src https://challenges.cloudflare.com https://js.paystack.co https://checkout.paystack.com https://bot.nairacloud.xyz",
            ].join("; "),
          },
          { key: "Document-Policy", value: "js-profiling" },
        ],
      },
    ];
  },
};

const sentryWebpackConfig = {
  org: "nnairacloud",
  project: "nairacloud-web",
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  widenClientFileUpload: true,
  disableLogger: true,
  // Proxy browser envelopes through Next to dodge ad blockers.
  tunnelRoute: "/monitoring",
  automaticVercelMonitors: false,
};

export default process.env.SENTRY_ENABLED === "true" && process.env.SENTRY_AUTH_TOKEN
  ? withSentryConfig(nextConfig, sentryWebpackConfig)
  : nextConfig;
