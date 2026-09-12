import { Injectable } from '@nestjs/common';
import { AppError, paginationMeta } from '@nairacloud/common';
import { AbuseStatus, PrismaService } from '@nairacloud/prisma';

@Injectable()
export class AbuseService {
  constructor(private readonly prisma: PrismaService) {}

  async flag(dto: {
    instanceId?: string;
    userId?: string;
    reason: string;
    evidence?: object;
  }) {
    return this.prisma.abuseCase.create({ data: dto });
  }

  async list(page: number, limit: number) {
    const where = { status: AbuseStatus.OPEN };
    const [total, items] = await this.prisma.$transaction([
      this.prisma.abuseCase.count({ where }),
      this.prisma.abuseCase.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: { instance: true, user: { select: { email: true, id: true } } },
      }),
    ]);
    return { items, meta: paginationMeta(page, limit, total) };
  }

  async resolve(id: string, resolvedBy: string, status: 'RESOLVED' | 'DISMISSED' = 'RESOLVED') {
    const row = await this.prisma.abuseCase.findUnique({ where: { id } });
    if (!row) throw new AppError('NOT_FOUND', 'Abuse case not found', 404);
    return this.prisma.abuseCase.update({
      where: { id },
      data: { status, resolvedAt: new Date(), resolvedBy },
    });
  }
}
