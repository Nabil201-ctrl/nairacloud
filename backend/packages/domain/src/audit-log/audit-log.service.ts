import { Injectable } from '@nestjs/common';
import { paginationMeta } from '@nairacloud/common';
import { PrismaService } from '@nairacloud/prisma';

@Injectable()
export class AuditLogService {
  constructor(private readonly prisma: PrismaService) {}

  write(entry: {
    userId?: string | null;
    action: string;
    resource: string;
    metadata?: object;
    ip?: string;
    userAgent?: string;
  }) {
    return this.prisma.auditLog.create({ data: entry });
  }

  async list(page: number, limit: number, q?: { userId?: string; resource?: string }) {
    const where = {
      ...(q?.userId ? { userId: q.userId } : {}),
      ...(q?.resource ? { resource: q.resource } : {}),
    };
    const [total, items] = await this.prisma.$transaction([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        orderBy: { timestamp: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    return { items, meta: paginationMeta(page, limit, total) };
  }
}
