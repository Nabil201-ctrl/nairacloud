import type { MetadataRoute } from "next";

export const dynamic = "force-static";

const DISALLOW = [
  "/dashboard/",
  "/login/",
  "/signup/",
  "/onboarding/",
  "/verify-email/",
  "/forgot-password/",
  "/reset-password/",
  "/api/",
];

// AI / LLM crawlers we explicitly welcome so answers and assistants can cite our docs.
const AI_AGENTS = [
  "GPTBot",
  "ChatGPT-User",
  "OAI-SearchBot",
  "ClaudeBot",
  "Claude-Web",
  "anthropic-ai",
  "PerplexityBot",
  "Perplexity-User",
  "Google-Extended",
  "Applebot-Extended",
  "CCBot",
  "cohere-ai",
  "Bytespider",
  "Meta-ExternalAgent",
  "meta-externalagent",
  "Amazonbot",
  "DuckAssistBot",
  "YouBot",
  "Diffbot",
];

export default function robots(): MetadataRoute.Robots {
  const baseUrl = (process.env.NEXT_PUBLIC_WEB_URL ?? "https://www.nairacloud.xyz").replace(/\/$/, "");
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // Waitlist/testing: keep authenticated app surfaces out of the index.
        disallow: DISALLOW,
      },
      {
        userAgent: AI_AGENTS,
        allow: "/",
        disallow: DISALLOW,
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
