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

/**
 * A service an app needs beyond its own containers — usually a database
 * (PostgreSQL, MySQL) or a cache (Redis). The deploy wizard asks the customer
 * to supply the connection string themselves (`envKey`). Managed hosting of
 * these services (we run Redis/Postgres/MySQL for you) is not available yet —
 * it is on the roadmap. `managed` is always `false` for now.
 */
export type PlatformDependency = {
  key: string;
  label: string;
  envKey: string;
  required: boolean;
  managed: boolean;
  /** Not yet available — reserved for when managed add-ons ship. */
  managedPriceUsd?: number;
  /** Input placeholder shown in the deploy wizard. */
  placeholder?: string;
  hint?: string;
};

export type PlatformEnvVar = {
  key: string;
  required: boolean;
  /** Short hint shown under the input. */
  hint?: string;
  placeholder?: string;
};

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
  /** Extra services this app needs; drives the deploy wizard's prompt. */
  dependencies?: PlatformDependency[];
  /**
   * App secrets / external keys the deploy wizard collects (API keys, admin
   * passwords, signing secrets). Mirrors App.envVars in seed-paas.
   */
  envVars?: PlatformEnvVar[];
};

/** USD/month added when NairaCloud hosts the given dependencies. */
export function managedDependencyCostUsd(
  deps: PlatformDependency[] | undefined,
  managedKeys: string[],
): number {
  if (!deps?.length) return 0;
  const managed = new Set(managedKeys);
  return deps.reduce(
    (sum, d) => sum + (managed.has(d.key) ? d.managedPriceUsd ?? 0 : 0),
    0,
  );
}

/** USD/month if we host every service this app needs (deps we cannot host are excluded). */
export function allManagedCostUsd(deps: PlatformDependency[] | undefined): number {
  return managedDependencyCostUsd(
    deps,
    (deps ?? []).filter((d) => d.managed).map((d) => d.key),
  );
}

/**
 * "PostgreSQL 16 · Redis 7" — the extra services an app cannot run without,
 * or null when it is self-contained. Used by the marketplace listings.
 */
export function requiredServicesLabel(
  deps: PlatformDependency[] | undefined,
): string | null {
  const required = (deps ?? []).filter((d) => d.required);
  return required.length ? required.map((d) => d.label).join(" · ") : null;
}

/**
 * Shared service definitions. `envKey` is the variable NairaCloud injects into
 * the app's stack; the customer supplies its value. Managed hosting of these
 * services (we run Redis/Postgres/MySQL for you) is not available yet — it is
 * on the roadmap. Keep these in sync with the `dependencies` in
 * backend/scripts/seed-paas.ts.
 */
const POSTGRES_DEP: PlatformDependency = {
  key: "postgres",
  label: "PostgreSQL 16",
  envKey: "DATABASE_URL",
  required: true,
  managed: false,
  hint: "Bring your own PostgreSQL connection string. Managed PostgreSQL (we run it for you) is coming soon.",
};

const MYSQL_DEP: PlatformDependency = {
  key: "mysql",
  label: "MySQL 8",
  envKey: "MYSQL_URL",
  required: true,
  managed: false,
  hint: "Bring your own MySQL connection string. Managed MySQL (we run it for you) is coming soon.",
};

const MARIADB_DEP: PlatformDependency = {
  key: "mariadb",
  label: "MariaDB 10",
  envKey: "MARIADB_URL",
  required: true,
  managed: false,
  hint: "Bring your own MariaDB connection string. Managed MariaDB (we run it for you) is coming soon.",
};

const REDIS_DEP: PlatformDependency = {
  key: "redis",
  label: "Redis 7",
  envKey: "REDIS_URL",
  required: true,
  managed: false,
  hint: "Bring your own Redis URL. Managed Redis (we run it for you) is coming soon.",
};

/**
 * Not a service we can host: shared nodes can't run nested Docker, so the
 * customer points Rakazo at a remote sandbox provider (or runs UI-only).
 */
const SANDBOX_DEP: PlatformDependency = {
  key: "sandbox",
  label: "Agent sandbox provider",
  envKey: "SANDBOX_PROVIDER",
  required: true,
  managed: false,
  hint: "none, e2b, daytona or box. Remote providers also need their API key — we can't run nested Docker on shared nodes.",
  placeholder: "none",
};

export const PLATFORM_CATEGORY_LABEL: Record<PlatformCategory, string> = {
  support: "Support & chat",
  "dev-tool": "Developer tools",
  ai: "AI",
  website: "Websites & files",
};

/** The open-source platforms we can pre-install today. Mirrors backend/scripts/seed-paas.ts. */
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
    dependencies: [POSTGRES_DEP, REDIS_DEP],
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
    envVars: [
      { key: "N8N_USER", required: true, placeholder: "admin" },
      { key: "N8N_PASSWORD", required: true, hint: "Basic-auth password for the n8n UI." },
    ],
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
    dependencies: [MYSQL_DEP],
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
    dependencies: [POSTGRES_DEP],
    envVars: [
      { key: "NEXTCLOUD_ADMIN_PASSWORD", required: true, hint: "Initial Nextcloud admin password." },
    ],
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
    dependencies: [POSTGRES_DEP],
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
    dependencies: [MARIADB_DEP, REDIS_DEP],
    envVars: [
      { key: "APPWRITE_CONSOLE_EMAIL", required: true, placeholder: "admin@example.com" },
      { key: "APPWRITE_CONSOLE_PASSWORD", required: true },
    ],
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
    dependencies: [POSTGRES_DEP],
    envVars: [
      { key: "SUPABASE_SERVICE_KEY", required: true, hint: "Service-role key for your Supabase stack." },
    ],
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
    envVars: [
      { key: "JENKINS_ADMIN_PASSWORD", required: true, hint: "Initial Jenkins admin password." },
    ],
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
    dependencies: [POSTGRES_DEP, REDIS_DEP],
    envVars: [
      { key: "PLANE_SECRET_KEY", required: true, hint: "Random secret used to sign Plane sessions." },
    ],
  },
  {
    slug: "rakazo",
    name: "Rakazo",
    category: "ai",
    // Rakazo is not on SimpleIcons, so we use the project's own app icon.
    logo: "https://rakazo.com/apple-touch-icon.png",
    description:
      "Open-source, self-hosted AI agents you own — persistent teammates with browser, terminal and file access, on your own model keys. Bots need a sandbox computer: point SANDBOX_PROVIDER at a remote provider (e2b / daytona / box) or run UI-only with none.",
    minRamMb: 2048,
    recommendedRamMb: 4096,
    minDiskGb: 40,
    port: 5173,
    dependencies: [POSTGRES_DEP, SANDBOX_DEP],
    envVars: [
      { key: "BETTER_AUTH_SECRET", required: true, hint: "Random secret for auth cookies." },
      { key: "ENCRYPTION_KEY", required: true },
      { key: "SCREEN_PROXY_SECRET", required: true },
      { key: "RAKAZO_PUBLIC_URL", required: true, placeholder: "https://your-host.nairacloud.xyz" },
      { key: "RAKAZO_HOST", required: true, placeholder: "your-host.nairacloud.xyz" },
    ],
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
  currency: "NGN",
  symbol: "₦",
} as const;

export function platformBySlug(slug: string): Platform | undefined {
  return PLATFORMS.find((p) => p.slug === slug);
}

export function platformByLabel(label: string): Platform | undefined {
  return PLATFORMS.find((p) => p.name === label);
}

export const MARKETPLACE_APP_SLUGS = new Set([
  "chatwoot",
  "n8n",
  "wordpress",
  "nextcloud",
  "mattermost",
  "gitea",
  "appwrite",
  "supabase",
  "jenkins",
  "plane",
  "rakazo",
]);

/** True when the image is a marketplace app (e.g. n8n, gitea, wordpress).
 * App containers run Docker-based services and deny direct SSH access;
 * SSH is only granted when rebuilt back to an empty OS image. */
export function isMarketplaceAppImage(image: string | undefined | null): boolean {
  return Boolean(image) && MARKETPLACE_APP_SLUGS.has(String(image));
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
