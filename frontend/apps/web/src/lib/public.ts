/** Public (unauthenticated) API shapes. Envelope-unwrapped by the backend contract. */
export type Plan = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  cpu: number;
  ramMb: number;
  storageGb: number;
  buildArtifactStorageGb?: number;
  objectStorageGb?: number;
  priceNgn: number;
  status: "ACTIVE" | "LIMITED" | "DISABLED";
  sortOrder: number;
  /** `shared` (basic, host port on the node's public IPv4) or `routed` (dedicated public IPv4). */
  networkMode?: "shared" | "routed";
  /** Whether instances on this plan are dedicated (single-tenant, privileged allowed). */
  dedicated?: boolean;
  /** Capability profile: minimal (shared), docker, or full (dedicated). */
  capSet?: "minimal" | "docker" | "full" | string;
  /** Usage-aware pricing. 0 means the dimension is not metered. */
  includedActiveUsers?: number;
  perActiveUserNgn?: number;
  includedTrafficGb?: number;
  perTrafficGbNgn?: number;
  perExtraCpuNgn?: number;
  perExtraRamGbNgn?: number;
  perExtraStorageGbNgn?: number;
};

/** One size tier with optional shared + dedicated plan variants from the catalog. */
export type PlanTier = {
  key: string;
  label: string;
  cpu: number;
  ramMb: number;
  storageGb: number;
  shared?: Plan;
  dedicated?: Plan;
  sortOrder: number;
};

function tierKey(plan: Plan): string {
  const slug = plan.slug.replace(/-dedicated$/, "").toLowerCase();
  if (slug) return slug;
  return plan.name.replace(/\s+dedicated$/i, "").trim().toLowerCase();
}

function tierLabel(plan: Plan): string {
  return plan.name.replace(/\s+dedicated$/i, "").trim();
}

/** Pair shared/dedicated catalog plans into size tiers (FREE, STARTER, …). */
export function groupPlansByTier(plans: Plan[]): PlanTier[] {
  const map = new Map<string, PlanTier>();
  for (const plan of plans) {
    if (plan.status === "DISABLED") continue;
    const key = tierKey(plan);
    const existing = map.get(key);
    const dedicated = Boolean(plan.dedicated) || /-dedicated$/.test(plan.slug) || /dedicated/i.test(plan.name);
    if (!existing) {
      map.set(key, {
        key,
        label: tierLabel(plan),
        cpu: plan.cpu,
        ramMb: plan.ramMb,
        storageGb: plan.storageGb,
        shared: dedicated ? undefined : plan,
        dedicated: dedicated ? plan : undefined,
        sortOrder: plan.sortOrder || 0,
      });
      continue;
    }
    if (dedicated) existing.dedicated = plan;
    else existing.shared = plan;
    existing.sortOrder = Math.min(
      existing.sortOrder || Number.MAX_SAFE_INTEGER,
      plan.sortOrder || Number.MAX_SAFE_INTEGER,
    );
    existing.cpu = existing.shared?.cpu ?? existing.dedicated?.cpu ?? existing.cpu;
    existing.ramMb = existing.shared?.ramMb ?? existing.dedicated?.ramMb ?? existing.ramMb;
    existing.storageGb = existing.shared?.storageGb ?? existing.dedicated?.storageGb ?? existing.storageGb;
    existing.label = tierLabel(existing.shared ?? existing.dedicated ?? plan);
  }
  return [...map.values()].sort(
    (a, b) =>
      (a.shared?.sortOrder ?? a.dedicated?.sortOrder ?? a.sortOrder) -
      (b.shared?.sortOrder ?? b.dedicated?.sortOrder ?? b.sortOrder),
  );
}

/** Shared-cluster plans only — the default path for most customers. */
export function sharedPlans(plans: Plan[]): Plan[] {
  return groupPlansByTier(plans)
    .map((t) => t.shared)
    .filter((p): p is Plan => Boolean(p));
}

export type PricingLine = {
  code: "base" | "users" | "traffic" | "cpu" | "ram" | "storage";
  label: string;
  quantity: number;
  unit: string;
  unitPriceNgn: number;
  amountNgn: number;
};

export type PlanFit = {
  users: boolean;
  traffic: boolean;
  cpu: boolean;
  ram: boolean;
  storage: boolean;
  provisionable: boolean;
};

export type PlanQuote = {
  plan: {
    id: string;
    name: string;
    slug: string;
    status: string;
    cpu: number;
    ramMb: number;
    storageGb: number;
    priceNgn: number;
  };
  requested: {
    activeUsers: number;
    trafficGb: number;
    cpu: number;
    ramGb: number;
    storageGb: number;
  };
  included: {
    activeUsers: number;
    trafficGb: number;
    cpu: number;
    ramGb: number;
    storageGb: number;
  };
  overage: {
    activeUsers: number;
    trafficGb: number;
    cpu: number;
    ramGb: number;
    storageGb: number;
  };
  lines: PricingLine[];
  totalNgn: number;
  effectivePerUserNgn: number;
  fits: PlanFit;
  warnings: string[];
  recommended: boolean;
  alternatives: Array<{
    planId: string;
    name: string;
    slug: string;
    totalNgn: number;
    fits: PlanFit;
  }>;
};

export type PricingQuoteResult = {
  requested: PlanQuote["requested"];
  quote: PlanQuote;
  consideredPlanIds: string[];
};

export type PricingQuoteInput = {
  activeUsers?: number;
  trafficGb?: number;
  cpu?: number;
  ramGb?: number;
  storageGb?: number;
  planId?: string;
};

export type PublicStats = { activeInstances: number; customers: number; onlineNodes: number };

export type PublicStatus = {
  overall: "operational" | "degraded";
  components: Record<string, "operational" | "degraded" | "major_outage">;
  openIncidents: Incident[];
  generatedAt: string;
};

export type Incident = {
  id: string;
  title: string;
  component: string;
  status: string;
  message: string | null;
  startedAt: string;
  resolvedAt: string | null;
};

export type LegalDocument = {
  type: string;
  version: string;
  lastUpdated: string;
  content: string;
  contentHtml?: string;
};

function base(): string {
  return process.env.NEXT_PUBLIC_API_URL ?? "https://api.nairacloud.xyz";
}

async function getJSON<T>(path: string, revalidate: number): Promise<T | null> {
  try {
    const res = await fetch(`${base()}${path}`, { next: { revalidate } });
    if (!res.ok) return null;
    const body = (await res.json()) as { success: boolean; data?: T };
    return body.success ? (body.data ?? null) : null;
  } catch {
    return null;
  }
}

/** Homepage aggregate (5min cache). Plans catalog (5min cache). */
export const getPublicStats = (): Promise<PublicStats | null> => getJSON<PublicStats>("/v1/public/stats", 300);
export const getPlans = (): Promise<Plan[] | null> => getJSON<Plan[]>("/v1/plans", 300);
/** Status page (30s cache per backend). Incident history (5min cache). */
export const getPublicStatus = (): Promise<PublicStatus | null> => getJSON<PublicStatus>("/v1/public/status", 30);
export const getIncidents = (): Promise<Incident[] | null> => getJSON<Incident[]>("/v1/public/incidents", 300);
/** Legal policies, authored as markdown in backend/legal-docs (5min cache). */
export const getLegalDocument = (type: string): Promise<LegalDocument | null> =>
  getJSON<LegalDocument>(`/v1/legal/${type}`, 300);

export function formatSpecs(p: Plan): string {
  const ram = p.ramMb >= 1024 ? `${p.ramMb / 1024}GB RAM` : `${p.ramMb}MB RAM`;
  return `${p.cpu} vCPU · ${ram} · ${p.storageGb}GB SSD`;
}

/**
 * Public pricing quote. Client-side because the calculator is interactive;
 * the same-origin route handler keeps the API origin (and CORS) out of the
 * browser, and the API stays the single source of truth for rates.
 */
export async function getPricingQuote(
  input: PricingQuoteInput,
  signal?: AbortSignal,
): Promise<PricingQuoteResult | null> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, String(value));
    }
  }
  try {
    const init: RequestInit = { cache: "no-store" };
    if (signal) init.signal = signal;
    const res = await fetch(`/api/pricing/quote?${params.toString()}`, init);
    if (!res.ok) return null;
    const body = (await res.json()) as { success: boolean; data?: PricingQuoteResult };
    return body.success ? (body.data ?? null) : null;
  } catch {
    return null;
  }
}
