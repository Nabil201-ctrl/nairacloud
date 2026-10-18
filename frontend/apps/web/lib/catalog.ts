/**
 * Image + marketplace catalog.
 *
 * Single source for the two things we advertise as "hostable":
 *   1. OS images   — must match backend `ALLOWED_IMAGES` (constants.ts).
 *   2. Open-source platforms — must match the seeded `App` catalog (seed-paas.ts).
 *
 * The dashboard deploy wizard and the marketing pages both read from here so a
 * platform can never be advertised on the site without the backend knowing it.
 */

export type PlatformCategory = "support" | "dev-tool" | "ai" | "website";

export type Platform = {
  /** Matches the backend App.slug and (for instance deploys) the app image slug. */
  slug: string;
  name: string;
  category: PlatformCategory;
  /** Brand mark, served from the SimpleIcons CDN. */
  logo: string;
  description: string;
  minRamMb: number;
  recommendedRamMb: number;
  minDiskGb: number;
  port: number;
};

export const PLATFORM_CATEGORY_LABEL: Record<PlatformCategory, string> = {
  support: "Support & chat",
  "dev-tool": "Developer tools",
  ai: "AI",
  website: "Websites & files",
};

/** Ten platforms we can pre-install today. Mirrors backend/scripts/seed-paas.ts. */
export const PLATFORMS: Platform[] = [
  {
    slug: "chatwoot",
    name: "Chatwoot",
    category: "support",
    logo: "https://cdn.simpleicons.org/chatwoot/16A34A",
    description: "Open-source customer engagement. Live chat, email, WhatsApp and Instagram in one inbox.",
    minRamMb: 1024,
    recommendedRamMb: 2048,
    minDiskGb: 20,
    port: 3000,
  },
  {
    slug: "n8n",
    name: "n8n",
    category: "dev-tool",
    logo: "https://cdn.simpleicons.org/n8n/E03A3E",
    description: "Fair-code workflow automation. Connect APIs and build automations without a SaaS bill.",
    minRamMb: 512,
    recommendedRamMb: 1024,
    minDiskGb: 10,
    port: 5678,
  },
  {
    slug: "wordpress",
    name: "WordPress",
    category: "website",
    logo: "https://cdn.simpleicons.org/wordpress/21759B",
    description: "The world's most popular website builder. Blogs, business sites and e-commerce.",
    minRamMb: 512,
    recommendedRamMb: 1024,
    minDiskGb: 10,
    port: 80,
  },
  {
    slug: "nextcloud",
    name: "Nextcloud",
    category: "website",
    logo: "https://cdn.simpleicons.org/nextcloud/0082C9",
    description: "Self-hosted files, calendar and collaboration. Your own Google Drive alternative.",
    minRamMb: 1024,
    recommendedRamMb: 2048,
    minDiskGb: 20,
    port: 80,
  },
  {
    slug: "mattermost",
    name: "Mattermost",
    category: "support",
    logo: "https://cdn.simpleicons.org/mattermost/0058CC",
    description: "Self-hosted team messaging. A secure Slack alternative you fully control.",
    minRamMb: 1024,
    recommendedRamMb: 2048,
    minDiskGb: 20,
    port: 8065,
  },
  {
    slug: "gitea",
    name: "Gitea",
    category: "dev-tool",
    logo: "https://cdn.simpleicons.org/gitea/65CD34",
    description: "Painless self-hosted Git service. A GitHub-like experience on your own infrastructure.",
    minRamMb: 1024,
    recommendedRamMb: 2048,
    minDiskGb: 10,
    port: 3000,
  },
  {
    slug: "appwrite",
    name: "Appwrite",
    category: "dev-tool",
    logo: "https://cdn.simpleicons.org/appwrite/F02E65",
    description: "Open-source backend for web and mobile. Auth, databases, storage and functions.",
    minRamMb: 2048,
    recommendedRamMb: 4096,
    minDiskGb: 20,
    port: 80,
  },
  {
    slug: "supabase",
    name: "Supabase",
    category: "dev-tool",
    logo: "https://cdn.simpleicons.org/supabase/3ECF8E",
    description: "Open-source Firebase alternative. Postgres, auth, instant APIs and realtime.",
    minRamMb: 4096,
    recommendedRamMb: 8192,
    minDiskGb: 50,
    port: 80,
  },
  {
    slug: "jenkins",
    name: "Jenkins",
    category: "dev-tool",
    logo: "https://cdn.simpleicons.org/jenkins/D24939",
    description: "The leading open-source automation server. CI/CD for any language, any platform.",
    minRamMb: 2048,
    recommendedRamMb: 4096,
    minDiskGb: 20,
    port: 8080,
  },
  {
    slug: "plane",
    name: "Plane",
    category: "dev-tool",
    logo: "https://cdn.simpleicons.org/plane/2563EB",
    description: "Open-source project management. A Jira and Linear alternative for software teams.",
    minRamMb: 2048,
    recommendedRamMb: 4096,
    minDiskGb: 20,
    port: 8080,
  },
];

export type Distro = {
  /** Matches backend ALLOWED_IMAGES. */
  slug: string;
  name: string;
  logo: string;
};

/** OS images the node agent can boot. Mirrors backend ALLOWED_IMAGES. */
export const DISTROS: Distro[] = [
  { slug: "ubuntu-22.04", name: "Ubuntu 22.04", logo: "https://cdn.simpleicons.org/ubuntu/E95420" },
  { slug: "ubuntu-24.04", name: "Ubuntu 24.04", logo: "https://cdn.simpleicons.org/ubuntu/E95420" },
  { slug: "debian-12", name: "Debian 12", logo: "https://cdn.simpleicons.org/debian/A81D33" },
  { slug: "almalinux-9", name: "AlmaLinux 9", logo: "https://cdn.simpleicons.org/almalinux/0F4266" },
];

export const PAYMENT = {
  currency: "USD",
  symbol: "$",
} as const;

export function platformBySlug(slug: string): Platform | undefined {
  return PLATFORMS.find((p) => p.slug === slug);
}

export function platformByLabel(label: string): Platform | undefined {
  return PLATFORMS.find((p) => p.name === label);
}

export function ramLabel(mb: number): string {
  return mb >= 1024 ? `${mb / 1024} GB` : `${mb} MB`;
}

/** Minimal structural shape shared by the public and dashboard Plan types. */
export type PlanLike = {
  id: string;
  name: string;
  ramMb: number;
  priceNgn?: number;
  /** Per-region overrides keyed by node region; missing regions fall back to priceNgn. */
  regionPrices?: Record<string, number>;
};

/**
 * Monthly price of a plan for a node region. Region is the node's region (e.g.
 * "eu-central"), so pricing follows where the instance/cluster actually runs.
 * A region with no override falls back to the plan's base price.
 */
export function priceInRegion(plan: PlanLike | undefined, region: string | undefined): number {
  const base = plan?.priceNgn ?? 0;
  if (!plan || !region) return base;
  const override = plan.regionPrices?.[region];
  return override === undefined ? base : override;
}

export type PlanFit = {
  /** too-small = blocks deploy, tight = runs but may feel slow, good = comfortable. */
  status: "too-small" | "tight" | "good";
  /** Human sentence to show next to the plan picker. */
  message: string;
  /** Smallest plan in the pool that meets the platform's recommended RAM. */
  suggested?: PlanLike | undefined;
};

/**
 * Pair a platform with a server plan so customers are nudged onto a plan that
 * keeps the app fast. Undersized plans are the main source of "it's slow" tickets.
 */
export function planFit(platform: Platform, plan: PlanLike, plans: PlanLike[]): PlanFit {
  const suggested = plans
    .filter((p) => p.ramMb >= platform.recommendedRamMb)
    .sort((a, b) => a.ramMb - b.ramMb)[0];

  if (plan.ramMb < platform.minRamMb) {
    return {
      status: "too-small",
      message: suggested
        ? `${platform.name} needs at least ${ramLabel(platform.minRamMb)} RAM. ${plan.name} has ${ramLabel(plan.ramMb)} — choose ${suggested.name} or larger.`
        : `${platform.name} needs at least ${ramLabel(platform.minRamMb)} RAM, but ${plan.name} only has ${ramLabel(plan.ramMb)}.`,
      suggested,
    };
  }

  if (plan.ramMb < platform.recommendedRamMb) {
    return {
      status: "tight",
      message: suggested
        ? `${platform.name} will run on ${plan.name}, but ${ramLabel(platform.recommendedRamMb)} RAM keeps it fast. We suggest ${suggested.name}.`
        : `${platform.name} will run on ${plan.name}, but ${ramLabel(platform.recommendedRamMb)} RAM keeps it fast under load.`,
      suggested,
    };
  }

  return {
    status: "good",
    message: `${platform.name} is a comfortable fit for ${plan.name}.`,
  };
}
