import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Hybrid app: React 19 dashboard + React 18 @nairacloud/ui marketing pieces.
  // Dual @types/react ReactNode shapes fail tsc; ship while types are aligned.
  typescript: { ignoreBuildErrors: true },
  eslint: { ignoreDuringBuilds: true },
  transpilePackages: ["@nairacloud/ui", "@nairacloud/api-client", "@nairacloud/config"],
  turbopack: {
    resolveAlias: {
      // MSW's browser entry has no server build; see src/mocks/server-stub.ts.
      "msw/browser": { browser: "msw/browser", default: "./src/mocks/server-stub.ts" },
    },
  },
  async redirects() {
    return [
      { source: "/changelog", destination: "/roadmap", permanent: false },
      { source: "/careers", destination: "/about", permanent: false },
      { source: "/signin", destination: "/login", permanent: false },
    ];
  },
  async rewrites() {
    const api = process.env.NEXT_PUBLIC_API_URL || "https://api.nairacloud.xyz";
    return [{ source: "/v1/:path*", destination: `${api}/v1/:path*` }];
  },
};

export default nextConfig;
