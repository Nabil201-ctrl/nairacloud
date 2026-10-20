/** Phase 1 platform zone for guest Hosts (wildcard *.nairacloud.xyz → node IP). */
export const PLATFORM_SITE_ZONE = 'nairacloud.xyz';

export const MAX_ROUTES_PER_INSTANCE = 10;

const LABEL_RE = /^[a-z0-9]([a-z0-9-]{0,30}[a-z0-9])?$/;

/** Labels that must not be used as route prefixes (platform / confusing). */
const RESERVED_ROUTE_LABELS = new Set([
  'www',
  'mail',
  'ftp',
  'ns',
  'cdn',
  'admin',
  'nairacloud',
  'ssl',
  'smtp',
  'imap',
  'pop',
]);

const DENIED_ORIGIN_PORTS = new Set([22, 25, 53, 137, 138, 139, 445, 1900, 5353]);

export type SiteRoute = {
  label: string;
  originPort: number;
  customDomains?: string[];
};

export type PublicSiteRoute = SiteRoute & {
  hostname: string;
  url: string;
  sslipHostname?: string | null;
  sslipUrl?: string | null;
};

/** Single DNS label under the wildcard: web-testednigga.nairacloud.xyz */
export function platformRouteHostname(label: string, instanceHostname: string): string | null {
  const l = String(label ?? '')
    .trim()
    .toLowerCase();
  const h = String(instanceHostname ?? '')
    .trim()
    .toLowerCase();
  if (!l || !h) return null;
  const leaf = `${l}-${h}`;
  if (leaf.length > 63) return null;
  return `${leaf}.${PLATFORM_SITE_ZONE}`;
}

export function platformRouteUrl(label: string, instanceHostname: string): string | null {
  const host = platformRouteHostname(label, instanceHostname);
  return host ? `https://${host}` : null;
}

/** Digits-safe sslip.io alias until *.nairacloud.xyz wildcard is live everywhere. */
export function sslipRouteHostname(
  label: string,
  instanceHostname: string,
  nodeIp?: string | null,
): string | null {
  const l = String(label ?? '')
    .trim()
    .toLowerCase();
  const h = String(instanceHostname ?? '')
    .trim()
    .toLowerCase();
  const ip = String(nodeIp ?? '').trim();
  if (!l || !h || !/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return null;
  const leaf = `${l}-${h}`;
  if (leaf.length > 63) return null;
  return `${ip}.${leaf}.sslip.io`;
}

export function validateRouteLabel(label: string): string | null {
  const l = String(label ?? '')
    .trim()
    .toLowerCase();
  if (!LABEL_RE.test(l)) {
    return 'label must be 1–32 chars: lowercase letters, digits, dashes';
  }
  if (RESERVED_ROUTE_LABELS.has(l)) {
    return `label "${l}" is reserved`;
  }
  return null;
}

export function validateOriginPort(port: number): string | null {
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return 'originPort must be 1–65535';
  }
  if (DENIED_ORIGIN_PORTS.has(port)) {
    return `origin port ${port} is not allowed for websites`;
  }
  return null;
}

export function normalizeRoutes(
  routes: unknown,
  fallback?: { webOriginPort?: number; customDomains?: string[] },
): SiteRoute[] {
  const out: SiteRoute[] = [];
  if (Array.isArray(routes)) {
    for (const raw of routes) {
      const r = raw as Partial<SiteRoute>;
      const label = String(r.label ?? '')
        .trim()
        .toLowerCase();
      const originPort = Number(r.originPort);
      if (validateRouteLabel(label) || validateOriginPort(originPort)) continue;
      const customDomains = Array.isArray(r.customDomains)
        ? r.customDomains.map((d) => String(d).trim().toLowerCase()).filter(Boolean)
        : [];
      out.push({ label, originPort, customDomains });
    }
  }
  if (out.length > 0) return out;
  const port =
    fallback?.webOriginPort && fallback.webOriginPort > 0 ? fallback.webOriginPort : 80;
  return [
    {
      label: 'web',
      originPort: validateOriginPort(port) ? 80 : port,
      customDomains: Array.isArray(fallback?.customDomains)
        ? fallback!.customDomains!.map((d) => String(d).trim().toLowerCase()).filter(Boolean)
        : [],
    },
  ];
}

export function publicizeRoutes(
  routes: SiteRoute[],
  instanceHostname: string,
  nodeIp?: string | null,
): PublicSiteRoute[] {
  return routes.map((r) => {
    const hostname = platformRouteHostname(r.label, instanceHostname) ?? '';
    const sslipHostname = sslipRouteHostname(r.label, instanceHostname, nodeIp);
    return {
      ...r,
      customDomains: r.customDomains ?? [],
      hostname,
      url: hostname ? `https://${hostname}` : '',
      sslipHostname,
      sslipUrl: sslipHostname ? `https://${sslipHostname}` : null,
    };
  });
}

/** Hosts the agent should put in the Caddyfile for one route. */
export function hostsForRoute(
  route: SiteRoute,
  instanceHostname: string,
  nodeIp?: string | null,
): string[] {
  const hosts: string[] = [];
  const platform = platformRouteHostname(route.label, instanceHostname);
  if (platform) hosts.push(platform);
  const sslip = sslipRouteHostname(route.label, instanceHostname, nodeIp);
  if (sslip) hosts.push(sslip);
  for (const d of route.customDomains ?? []) {
    const h = String(d).trim().toLowerCase();
    if (h) hosts.push(h);
  }
  return hosts;
}
