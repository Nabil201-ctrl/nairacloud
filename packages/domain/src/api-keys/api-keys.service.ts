import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';
import { AppError, randomToken, type AuthenticatedUser } from '@nairacloud/common';
import { PrismaService, UserStatus } from '@nairacloud/prisma';

const PREFIX_LIVE = 'nc_live_';

@Injectable()
export class ApiKeyService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, name: string) {
    const raw = PREFIX_LIVE + randomToken(16);
    const hashedKey = await argon2.hash(raw);
    const prefix = raw.slice(0, 12);
    const row = await this.prisma.apiKey.create({
      data: { userId, name, prefix, hashedKey },
    });
    return {
      id: row.id,
      name: row.name,
      prefix: row.prefix,
      key: raw,
      createdAt: row.createdAt,
      warning: 'Store this key now. It will not be shown again.',
    };
  }

  async list(userId: string) {
    const keys = await this.prisma.apiKey.findMany({
      where: { userId, revokedAt: null },
      orderBy: { createdAt: 'desc' },
      select: { id: true, name: true, prefix: true, lastUsedAt: true, createdAt: true },
    });
    return keys;
  }

  async revoke(userId: string, id: string) {
    const key = await this.prisma.apiKey.findFirst({ where: { id, userId } });
    if (!key) throw new AppError('NOT_FOUND', 'API key not found', 404);
    await this.prisma.apiKey.update({ where: { id }, data: { revokedAt: new Date() } });
    return { message: 'API key revoked' };
  }

  async authenticate(raw: string): Promise<AuthenticatedUser> {
    if (!raw.startsWith(PREFIX_LIVE) && !raw.startsWith('nc_test_')) {
      throw new AppError('UNAUTHORIZED', 'Invalid API key', 401);
    }
    const prefix = raw.slice(0, 12);
    const candidates = await this.prisma.apiKey.findMany({
      where: { prefix, revokedAt: null },
      include: { user: { include: { organizations: true } } },
    });
    for (const candidate of candidates) {
      const match = await argon2.verify(candidate.hashedKey, raw);
      if (!match) continue;
      if (candidate.user.status !== UserStatus.ACTIVE) {
        throw new AppError('ACCOUNT_SUSPENDED', 'Account is not active', 403);
      }
      await this.prisma.apiKey.update({
        where: { id: candidate.id },
        data: { lastUsedAt: new Date() },
      });
      return {
        id: candidate.user.id,
        email: candidate.user.email,
        role: candidate.user.role,
        orgId: candidate.user.organizations[0]?.organizationId ?? '',
        name: candidate.user.name,
        status: candidate.user.status,
        authMethod: 'api_key',
      };
    }
    throw new AppError('UNAUTHORIZED', 'Invalid API key', 401);
  }
}
