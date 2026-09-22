import { Injectable } from '@nestjs/common';
import { AppError, SUPPORT_CATEGORIES, paginationMeta } from '@nairacloud/common';
import { SupportMessageModel, SupportTicketModel } from '@nairacloud/mongoose';

@Injectable()
export class SupportService {
  async create(userId: string, dto: { category: string; subject: string; body: string }) {
    if (!SUPPORT_CATEGORIES.includes(dto.category as (typeof SUPPORT_CATEGORIES)[number])) {
      throw new AppError('INVALID_CATEGORY', 'Unknown support category', 400);
    }
    const ticket = await SupportTicketModel.create({
      userId,
      category: dto.category,
      subject: dto.subject,
    });
    await SupportMessageModel.create({ ticketId: ticket.id, authorId: userId, body: dto.body });
    const messages = await SupportMessageModel.find({ ticketId: ticket.id }).sort({ createdAt: 1 });
    return { ...ticket.toJSON(), messages };
  }

  async list(userId: string, page: number, limit: number, role?: string) {
    const where = role === 'ADMIN' || role === 'SUPPORT' ? {} : { userId };
    const [total, items] = await Promise.all([
      SupportTicketModel.countDocuments(where),
      SupportTicketModel.find(where).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    ]);
    return { items, meta: paginationMeta(page, limit, total) };
  }

  async get(userId: string, id: string, role?: string) {
    const ticket = await SupportTicketModel.findById(id);
    if (!ticket) throw new AppError('NOT_FOUND', 'Ticket not found', 404);
    if (ticket.userId !== userId && role !== 'ADMIN' && role !== 'SUPPORT') {
      throw new AppError('NOT_FOUND', 'Ticket not found', 404);
    }
    const messages = await SupportMessageModel.find({ ticketId: id }).sort({ createdAt: 1 });
    return { ...ticket.toJSON(), messages };
  }

  async addMessage(userId: string, id: string, body: string, role?: string) {
    await this.get(userId, id, role);
    return SupportMessageModel.create({ ticketId: id, authorId: userId, body });
  }

  async patch(userId: string, id: string, status: string, role?: string) {
    await this.get(userId, id, role);
    if (!['open', 'pending', 'resolved'].includes(status)) {
      throw new AppError('BAD_REQUEST', 'Invalid status', 400);
    }
    await SupportTicketModel.updateOne({ _id: id }, { status });
    return SupportTicketModel.findById(id);
  }
}