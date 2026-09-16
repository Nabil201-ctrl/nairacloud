import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/dashboard/", "/onboarding/", "/verify-email/", "/forgot-password/", "/reset-password/"],
      },
    ],
    sitemap: `${(process.env.NEXT_PUBLIC_WEB_URL ?? "https://www.nairacloud.xyz").replace(/\/$/, "")}/sitemap.xml`,
  };
}