import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AlertEmailCooldownModel, NotificationModel, UserModel } from '@nairacloud/mongoose';
import { MailService } from '../mail/mail.service';
import { RealtimePublisher } from '../realtime/realtime.publisher';
import { nodeStatusAdminEmail } from '../mail/templates';

/**
 * Email cadence for a single alert episode: the first mail goes out
 * immediately, then at most one resend after 30 minutes, 3 hours and a
 * further 3 hours while the issue persists. `resolved()` clears the state
 * so the next episode starts with an immediate email again.
 */
const RESEND_DELAYS = [30 * 60_000, 3 * 3_600_000, 3 * 3_600_000];
const MAX_SENDS = RESEND_DELAYS.length + 1;
// If an alert stays silent for this long, a new trigger starts a new episode.
const RESET_AFTER = 24 * 3_600_000;

const REDACT_TAGS = ['secret', 'password', 'hmac', 'token', 'privatekey'];

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Flattens alert metadata into readable "key: value" lines (no JSON blobs).
 * Nested objects become dot paths; arrays of scalars are joined inline;
 * arrays of objects are enumerated. Paths that look sensitive are skipped.
 */
function flattenMeta(prefix: string, value: unknown, out: string[], depth: number): void {
  if (depth > 6) {
    out.push(`${prefix || 'detail'}: (too deep to show)`);
    return;
  }
  if (value === null || value === undefined) return;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    out.push(`${prefix || 'detail'}: ${value}`);
    return;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) {
      out.push(`${prefix || 'list'}: none`);
      return;
    }
    if (value.every((v) => v === null || typeof v !== 'object')) {
      out.push(`${prefix || 'list'}: ${value.join(', ')}`);
      return;
    }
    value.forEach((v, i) => flattenMeta(`${prefix || 'item'}[${i}]`, v, out, depth + 1));
    return;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0) {
      out.push(`${prefix || 'detail'}: —`);
      return;
    }
    for (const [k, v] of entries) {
      const path = prefix ? `${prefix}.${k}` : k;
      if (REDACT_TAGS.some((t) => path.toLowerCase().includes(t))) continue;
      flattenMeta(path, v, out, depth + 1);
    }
    return;
  }
  out.push(`${prefix || 'detail'}: ${String(value)}`);
}

const MAX_DETAIL_LINES = 60;

@Injectable()
export class AlertsService {
  private readonly logger = new Logger(AlertsService.name);

  constructor(
    private readonly mail: MailService,
    private readonly realtime: RealtimePublisher,
    private readonly config: ConfigService,
  ) {}

  async admin(type: string, title: string, metadata?: object) {
    this.logger.warn(`ADMIN ALERT ${type}: ${title}`);
    await this.realtime.alert('admin', { type, title, metadata });
    const admins = await UserModel.find({ role: 'ADMIN', status: 'ACTIVE' });
    for (const admin of admins) {
      await NotificationModel.create({
        userId: admin.id,
        type,
        title,
        body: title,
        metadata: metadata as object,
      });
    }
    if (!(await this.emailDue(type, metadata))) return;
    const override = this.config.get<string>('ADMIN_ALERT_EMAIL');
    const recipients = override ? [override] : admins.map((a) => a.email);
    const lines: string[] = [];
    if (metadata) flattenMeta('', metadata, lines, 0);
    const shown = lines.slice(0, MAX_DETAIL_LINES);
    const detail = shown.length
      ? `<ul style="margin:4px 0 0;padding-left:16px;">${shown
          .map((l) => `<li>${escapeHtml(l)}</li>`)
          .join('')}</ul>`
      : `<p>No extra details were recorded.</p>`;
    const trunc =
      lines.length > MAX_DETAIL_LINES
        ? `<p>… and ${lines.length - MAX_DETAIL_LINES} more details (see the dashboard).</p>`
        : '';
    const text = `${title}${lines.length ? `\n${shown.join('\n')}` : ''}`;
    for (const email of recipients) {
      try {
        await this.mail.send({
          to: email,
          subject: `[NairaCloud] ${title}`,
          html: `<p>${escapeHtml(title)}</p>${detail}${trunc}`,
          text,
        });
      } catch (err) {
        // A provider outage/quota must never fail the caller (e.g. a node
        // heartbeat) just because the alert email could not be delivered.
        this.logger.error(
          `Failed to send ADMIN ALERT email to ${email}: ${(err as Error).message}`,
        );
      }
    }
  }

  /**
   * Node health alert with a readable, structured email: node details,
   * who is affected, and next steps. Used for OFFLINE and snapshot uploads.
   */
  async nodeStatusAdmin(
    type: string,
    title: string,
    metadata: {
      nodeId: string;
      nodeName: string;
      nodeIp: string | null;
      nodeStatus: string;
      lastHeartbeatAt?: string | null;
      totalCpu: number | null;
      totalRamMb: number | null;
      totalStorageGb: number | null;
      instanceCount: number;
      userCount: number;
      nodeBackupUrl: string | null;
      nodeBackupZip: string | null;
    },
  ) {
    // Don't spam the admin: respect the same cooldown as regular admin alerts.
    if (!(await this.emailDue(type, metadata))) return;

    const admins = await UserModel.find({ role: 'ADMIN', status: 'ACTIVE' });
    if (!admins.length) return;

    await this.realtime.alert('admin', { type, title, metadata });
    for (const admin of admins) {
      await NotificationModel.create({
        userId: admin.id,
        type,
        title,
        body: title,
        metadata: metadata as object,
      });
    }

    const override = this.config.get<string>('ADMIN_ALERT_EMAIL');
    const recipients = override ? [override] : admins.map((a) => a.email);

    const {
      nodeId,
      nodeName,
      nodeIp,
      nodeStatus,
      lastHeartbeatAt,
      totalCpu,
      totalRamMb,
      totalStorageGb,
      instanceCount,
      userCount,
      nodeBackupUrl,
      nodeBackupZip,
    } = metadata;

    for (const email of recipients) {
      try {
        const tpl = this.templateForNode({
          nodeId,
          nodeName,
          nodeIp,
          nodeStatus,
          lastHeartbeatAt,
          totalCpu,
          totalRamMb,
          totalStorageGb,
          instanceCount,
          userCount,
          nodeBackupUrl,
          nodeBackupZip,
        });
        await this.mail.send({ to: email, ...tpl });
        this.logger.log(
          `Node status alert sent to ${email} type=${type} node=${nodeName} instances=${instanceCount}`,
        );
      } catch (err) {
        this.logger.error(
          `Failed to send node status alert to ${email}: ${(err as Error).message}`,
        );
      }
    }
  }

  private templateForNode(m: {
    nodeId: string;
    nodeName: string;
    nodeIp: string | null;
    nodeStatus: string;
    lastHeartbeatAt?: string | null;
    totalCpu: number | null;
    totalRamMb: number | null;
    totalStorageGb: number | null;
    instanceCount: number;
    userCount: number;
    nodeBackupUrl: string | null;
    nodeBackupZip: string | null;
  }) {
    return nodeStatusAdminEmail({
      alertType: m.nodeStatus === 'OFFLINE' ? 'node.offline' : 'node.offline.backup',
      ...m,
    });
  }

  async resolved(type: string, metadata?: object) {
    await AlertEmailCooldownModel.deleteOne({ key: this.cooldownKey(type, metadata) }).catch(
      () => undefined,
    );
  }

  private cooldownKey(type: string, metadata?: object): string {
    const m = metadata as { nodeId?: string; instanceId?: string } | undefined;
    const nodeId = m?.nodeId;
    const instanceId = m?.instanceId;
    // Egress-breakout alerts are scoped per instance so one compromised
    // container does not collapse every alert on its node into a single
    // cooldown bucket (and vice versa).
    if (type === 'instance.egress_breach' && instanceId) {
      return `${type}:${nodeId}:${instanceId}`;
    }
    return nodeId ? `${type}:${nodeId}` : type;
  }

  /** Returns true when an email should go out for this alert episode. */
  private async emailDue(type: string, metadata?: object): Promise<boolean> {
    const key = this.cooldownKey(type, metadata);
    const now = Date.now();
    const state = await AlertEmailCooldownModel.findOne({ key }).catch(() => null);
    if (!state || now - (state.lastSentAt?.getTime() ?? 0) > RESET_AFTER) {
      await AlertEmailCooldownModel.updateOne(
        { key },
        { $set: { sentCount: 1, lastSentAt: new Date(), updatedAt: new Date() } },
        { upsert: true },
      ).catch(() => undefined);
      return true;
    }
    if (state.sentCount >= MAX_SENDS) return false;
    const delay = RESEND_DELAYS[state.sentCount - 1];
    if (delay === undefined || now - state.lastSentAt.getTime() < delay) return false;
    await AlertEmailCooldownModel.updateOne(
      { _id: state.id },
      { $set: { sentCount: state.sentCount + 1, lastSentAt: new Date(), updatedAt: new Date() } },
    ).catch(() => undefined);
    return true;
  }
}
