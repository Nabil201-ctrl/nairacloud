import { withPostHogConfig } from "@posthog/nextjs-config";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: 'standalone',
  // Required for instrumentation.ts on Next.js 14.x
  experimental: { instrumentationHook: true },
  async rewrites() {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://api:3000';
    return [{ source: "/v1/:path*", destination: `${apiUrl}/v1/:path*` }];
  },
  async headers() {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'https://api.nairacloud.xyz';
    const wsUrl = process.env.NEXT_PUBLIC_WS_URL || 'https://api.nairacloud.xyz';
    const wsSecure = wsUrl.replace(/^http:/, 'ws:').replace(/^https:/, 'wss:');
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline'",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data:",
              `connect-src 'self' ${apiUrl} ${wsUrl} ${wsSecure} https: wss:`,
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
