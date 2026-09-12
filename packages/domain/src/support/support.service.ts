import { Injectable } from '@nestjs/common';
import { AppError, SUPPORT_CATEGORIES, paginationMeta } from '@nairacloud/common';
import { PrismaService } from '@nairacloud/prisma';

@Injectable()
export class SupportService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: { category: string; subject: string; body: string }) {
    if (!SUPPORT_CATEGORIES.includes(dto.category as (typeof SUPPORT_CATEGORIES)[number])) {
      throw new AppError('INVALID_CATEGORY', 'Unknown support category', 400);
    }
    return this.prisma.supportTicket.create({
      data: {
        userId,
        category: dto.category,
        subject: dto.subject,
        messages: { create: { authorId: userId, body: dto.body } },
      },
      include: { messages: true },
    });
  }

  async list(userId: string, page: number, limit: number, role?: string) {
    const where = role === 'ADMIN' || role === 'SUPPORT' ? {} : { userId };
    const [total, items] = await this.prisma.$transaction([
      this.prisma.supportTicket.count({ where }),
      this.prisma.supportTicket.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    return { items, meta: paginationMeta(page, limit, total) };
  }

  async get(userId: string, id: string, role?: string) {
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });
    if (!ticket) throw new AppError('NOT_FOUND', 'Ticket not found', 404);
    if (ticket.userId !== userId && role !== 'ADMIN' && role !== 'SUPPORT') {
      throw new AppError('NOT_FOUND', 'Ticket not found', 404);
    }
    return ticket;
  }

  async addMessage(userId: string, id: string, body: string, role?: string) {
    await this.get(userId, id, role);
    return this.prisma.supportMessage.create({
      data: { ticketId: id, authorId: userId, body },
    });
  }

  async patch(userId: string, id: string, status: string, role?: string) {
    await this.get(userId, id, role);
    if (!['open', 'pending', 'resolved'].includes(status)) {
      throw new AppError('BAD_REQUEST', 'Invalid status', 400);
    }
    return this.prisma.supportTicket.update({ where: { id }, data: { status } });
  }
}
