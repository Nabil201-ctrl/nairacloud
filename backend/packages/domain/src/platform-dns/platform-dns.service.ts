import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { platformHostsForRoute, type SiteRoute } from '../instances/site-routes';

type DnsRecord = {
  id: string;
  name: string;
  type: string;
  value: string;
  ttl?: number;
};

type InstanceRef = {
  id: string;
  hostname: string;
};

const PLATFORM_MANAGED_TYPES = new Set(['A', 'AAAA', 'CNAME', 'ALIAS']);

/**
 * Keeps the public DNS records for a node's site hostnames in sync with the
 * control plane. Site hostnames get explicit A records, so a route on any node
 * works without moving the wildcard away from the Vercel marketing sites.
 *
 * All calls are best-effort. A DNS failure must never roll back a route change
 * that the customer already made; the sslip alias remains available.
 */
@Injectable()
export class PlatformDnsService {
  private readonly logger = new Logger(PlatformDnsService.name);
  private readonly token: string;
  private readonly teamId: string;
  private readonly zone: string;

  constructor(private readonly config: ConfigService) {
    this.token = String(this.config.get<string>('VERCEL_API_TOKEN') ?? '').trim();
    this.teamId = String(this.config.get<string>('VERCEL_TEAM_ID') ?? '').trim();
    this.zone = String(this.config.get<string>('PLATFORM_DNS_ZONE') ?? 'nairacloud.xyz')
      .trim()
      .toLowerCase();
  }

  get enabled(): boolean {
    return Boolean(this.token && this.zone);
  }

  /**
   * Create/update A records for every NairaCloud hostname on this instance.
   * `previousRoutes` lets us remove records for sites that were deleted.
   */
  async syncInstance(
    instance: InstanceRef,
    routes: SiteRoute[],
    nodeIp?: string | null,
    previousRoutes: SiteRoute[] = [],
    previousHostname?: string,
  ): Promise<void> {
    if (!this.enabled) return;
    const ip = String(nodeIp ?? '').trim();
    if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
      this.logger.warn(`DNS sync skipped for ${instance.id}: node has no IPv4 address`);
      return;
    }

    const desired = platformHostsForRoute(routes, instance.hostname);
    const previous =
      previousRoutes.length > 0
        ? platformHostsForRoute(previousRoutes, previousHostname ?? instance.hostname)
        : new Set<string>();
    if (desired.size === 0 && previous.size === 0) return;

    try {
      const records = await this.listRecords();
      const byName = new Map<string, DnsRecord[]>();
      for (const record of records) {
        const name = this.relativeName(record.name);
        if (name === null) continue;
        const list = byName.get(name) ?? [];
        list.push(record);
        byName.set(name, list);
      }

      for (const host of desired) {
        const name = this.relativeName(host);
        if (name === null) continue;
        const existing = byName.get(name) ?? [];
        const goodA = existing.find((r) => r.type === 'A' && r.value === ip);
        const conflicts = existing.filter(
          (r) => PLATFORM_MANAGED_TYPES.has(r.type) && r !== goodA,
        );

        // A correct A record already exists. Clean up stale CNAME/ALIAS/AAAA
        // records at the same name so DNS cannot prefer the wrong target.
        if (goodA && conflicts.length === 0) continue;

        for (const record of conflicts) {
          await this.deleteRecord(record.id);
        }
        if (goodA) {
          byName.set(name, [goodA]);
          continue;
        }
        await this.createRecord(name, ip);
        byName.set(name, [{ id: '', name, type: 'A', value: ip }]);
      }

      for (const host of previous) {
        if (desired.has(host)) continue;
        const name = this.relativeName(host);
        if (name === null) continue;
        const existing = byName.get(name) ?? [];
        for (const record of existing) {
          if (PLATFORM_MANAGED_TYPES.has(record.type)) {
            await this.deleteRecord(record.id);
          }
        }
      }
    } catch (err) {
      this.logger.warn(
        `DNS sync failed for ${instance.id} (${instance.hostname}): ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  private async listRecords(): Promise<DnsRecord[]> {
    const data = await this.request<{ records?: DnsRecord[] }>(
      'GET',
      `/v5/domains/${encodeURIComponent(this.zone)}/records?limit=100`,
    );
    return data.records ?? [];
  }

  private async createRecord(name: string, ip: string): Promise<void> {
    await this.request('POST', `/v2/domains/${encodeURIComponent(this.zone)}/records`, {
      name,
      type: 'A',
      value: ip,
      ttl: 60,
      comment: 'NairaCloud site route',
    });
  }

  private async deleteRecord(id: string): Promise<void> {
    await this.request(
      'DELETE',
      `/v2/domains/${encodeURIComponent(this.zone)}/records/${encodeURIComponent(id)}`,
    );
  }

  private async request<T>(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    path: string,
    data?: unknown,
  ): Promise<T> {
    const url = new URL(`https://api.vercel.com${path}`);
    if (this.teamId) url.searchParams.set('teamId', this.teamId);
    const res = await axios.request<T>({
      method,
      url: url.toString(),
      data,
      timeout: 10_000,
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
      },
    });
    return res.data;
  }

  /**
   * Accepts both the FQDN we generate (`metys-ai.nairacloud.xyz`) and the
   * relative name Vercel returns from its record list (`metys-ai`).
   */
  private relativeName(host: string): string | null {
    const value = String(host ?? '')
      .trim()
      .toLowerCase()
      .replace(/\.$/, '');
    if (!value) return null;
    if (value === this.zone) return '';
    const suffix = `.${this.zone}`;
    if (value.endsWith(suffix)) return value.slice(0, -suffix.length);
    // Vercel lists record names relative to the zone. A single label (or `*`)
    // is safe; anything with a dot is not one of our platform hostnames.
    if (!value.includes('.')) return value;
    return null;
  }
}
