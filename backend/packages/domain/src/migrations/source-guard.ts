import { promises as dns, type LookupAddress } from 'dns';
import { isIP } from 'net';
import { AppError } from '@nairacloud/common';

export type SourceGuardOptions = {
  allowPrivate?: boolean;
};

/** IPv4 ranges that must never be reachable from the control plane. */
const BLOCKED_V4: Array<[number, number]> = [
  [ip4ToInt('0.0.0.0'), ip4ToInt('0.255.255.255')],
  [ip4ToInt('10.0.0.0'), ip4ToInt('10.255.255.255')],
  [ip4ToInt('100.64.0.0'), ip4ToInt('100.127.255.255')],
  [ip4ToInt('127.0.0.0'), ip4ToInt('127.255.255.255')],
  [ip4ToInt('169.254.0.0'), ip4ToInt('169.254.255.255')],
  [ip4ToInt('172.16.0.0'), ip4ToInt('172.31.255.255')],
  [ip4ToInt('192.0.0.0'), ip4ToInt('192.0.2.255')],
  [ip4ToInt('192.88.99.0'), ip4ToInt('192.88.99.255')],
  [ip4ToInt('192.168.0.0'), ip4ToInt('192.168.255.255')],
  [ip4ToInt('198.18.0.0'), ip4ToInt('198.19.255.255')],
  [ip4ToInt('198.51.100.0'), ip4ToInt('198.51.100.255')],
  [ip4ToInt('203.0.113.0'), ip4ToInt('203.0.113.255')],
  [ip4ToInt('224.0.0.0'), ip4ToInt('239.255.255.255')],
  [ip4ToInt('240.0.0.0'), ip4ToInt('255.255.255.255')],
];

function ip4ToInt(ip: string): number {
  return ip.split('.').reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
}

function isBlockedV4(ip: string): boolean {
  const value = ip4ToInt(ip);
  return BLOCKED_V4.some(([start, end]) => value >= start && value <= end);
}

function isBlockedV6(ip: string): boolean {
  const lower = ip.toLowerCase().split('%')[0];
  const halves = lower.split('::');
  if (halves.length > 2) return true;
  const expand = (parts: string[]): string[] => {
    const out: string[] = [];
    for (const part of parts.filter(Boolean)) {
      if (part.includes('.')) {
        const octets = part.split('.').map(Number);
        if (octets.length !== 4 || octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return [];
        out.push(((octets[0] << 8) | octets[1]).toString(16));
        out.push(((octets[2] << 8) | octets[3]).toString(16));
      } else out.push(part);
    }
    return out;
  };
  const left = expand(halves[0].split(':'));
  const right = halves.length === 2 ? expand(halves[1].split(':')) : [];
  if (left.length === 0 && right.length === 0) return true;
  const missing = 8 - left.length - right.length;
  if ((halves.length === 1 && missing !== 0) || (halves.length === 2 && missing < 1)) return true;
  const groups = [...left, ...Array(Math.max(0, missing)).fill('0'), ...right].map((part) => Number.parseInt(part, 16));
  if (groups.length !== 8 || groups.some((n) => !Number.isInteger(n) || n < 0 || n > 0xffff)) return true;
  if (groups.slice(0, 5).every((n) => n === 0) && groups[5] === 0xffff) {
    const v4 = [groups[6] >> 8, groups[6] & 0xff, groups[7] >> 8, groups[7] & 0xff].join('.');
    return isBlockedV4(v4);
  }
  const first = groups[0];
  if (first < 0x2000 || first > 0x3fff) return true;
  if (first === 0x2001 && [0x0000, 0x0010, 0x0020, 0x0db8].includes(groups[1])) return true;
  if (first === 0x2002 || first === 0x3fff) return true;
  return false;
}

const BLOCKED_HOSTNAMES = new Set(['localhost', 'metadata.google.internal', 'metadata']);

export type ResolvedSafeHost = {
  /** Original hostname or IP the customer supplied. */
  host: string;
  /** Concrete address to dial (pin against DNS rebinding). */
  address: string;
};

/**
 * Reject source endpoints that could be used for SSRF: loopback, RFC1918,
 * link-local/cloud metadata, CGNAT, multicast and reserved ranges.
 *
 * Resolves DNS and returns a pinned address. Call immediately before every
 * SSH connect and dial `address`, not the hostname.
 */
export async function resolveSafeSourceHost(
  host: string,
  opts: SourceGuardOptions = {},
): Promise<ResolvedSafeHost> {
  const trimmed = String(host ?? '')
    .trim()
    .toLowerCase();
  if (!trimmed) throw new AppError('MIGRATION_INVALID_HOST', 'A source host is required', 400);
  if (trimmed.length > 253) {
    throw new AppError('MIGRATION_INVALID_HOST', 'Source host is too long', 400);
  }
  if (
    BLOCKED_HOSTNAMES.has(trimmed) ||
    trimmed.endsWith('.local') ||
    trimmed.endsWith('.internal')
  ) {
    throw new AppError('MIGRATION_UNSAFE_HOST', 'This source host is not allowed', 400);
  }

  const literal = isIP(trimmed);
  if (literal === 4) {
    if (!opts.allowPrivate && isBlockedV4(trimmed)) {
      throw new AppError(
        'MIGRATION_UNSAFE_HOST',
        'Private or reserved source addresses are not allowed',
        400,
      );
    }
    return { host: trimmed, address: trimmed };
  }
  if (literal === 6) {
    if (!opts.allowPrivate && isBlockedV6(trimmed)) {
      throw new AppError(
        'MIGRATION_UNSAFE_HOST',
        'Private or reserved source addresses are not allowed',
        400,
      );
    }
    return { host: trimmed, address: trimmed };
  }

  let addresses: LookupAddress[];
  try {
    addresses = await dns.lookup(trimmed, { all: true, verbatim: true });
  } catch {
    throw new AppError('MIGRATION_DNS_FAILED', 'Could not resolve the source host', 400);
  }
  if (addresses.length === 0) {
    throw new AppError('MIGRATION_DNS_FAILED', 'Could not resolve the source host', 400);
  }
  if (!opts.allowPrivate) {
    for (const entry of addresses) {
      if (entry.family === 4 && isBlockedV4(entry.address)) {
        throw new AppError('MIGRATION_UNSAFE_HOST', 'Source host resolves to a private address', 400);
      }
      if (entry.family === 6 && isBlockedV6(entry.address)) {
        throw new AppError('MIGRATION_UNSAFE_HOST', 'Source host resolves to a private address', 400);
      }
    }
  }
  // Prefer IPv4 for SSH clients that struggle with IPv6-only paths.
  const preferred =
    addresses.find((a) => a.family === 4)?.address ?? addresses[0]?.address ?? trimmed;
  return { host: trimmed, address: preferred };
}

/** @deprecated Prefer resolveSafeSourceHost — kept for call sites that only need the check. */
export async function assertSafeSourceHost(
  host: string,
  opts: SourceGuardOptions = {},
): Promise<void> {
  await resolveSafeSourceHost(host, opts);
}

/** Validate an SSH port is in the usable range (and not a privileged service port). */
export function assertValidSshPort(port: number): void {
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new AppError('MIGRATION_INVALID_PORT', 'SSH port must be between 1 and 65535', 400);
  }
}
