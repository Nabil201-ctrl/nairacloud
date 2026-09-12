import { Injectable } from '@nestjs/common';
import { AppError, paginationMeta } from '@nairacloud/common';
import { PrismaService } from '@nairacloud/prisma';

@Injectable()
export class InvoicesService {
  constructor(private readonly prisma: PrismaService) {}

  async listForUser(userId: string, page: number, limit: number) {
    const where = { userId };
    const [total, items] = await this.prisma.$transaction([
      this.prisma.invoice.count({ where }),
      this.prisma.invoice.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    return { items, meta: paginationMeta(page, limit, total) };
  }

  async pdf(userId: string, id: string) {
    const invoice = await this.prisma.invoice.findFirst({ where: { id, userId } });
    if (!invoice) throw new AppError('NOT_FOUND', 'Invoice not found', 404);
    if (invoice.pdfUrl) return { url: invoice.pdfUrl };
    return {
      number: invoice.number,
      amountNgn: invoice.amountNgn,
      status: invoice.status,
      dueDate: invoice.dueDate,
      paidAt: invoice.paidAt,
      html: `<html><body><h1>NairaCloud Invoice ${invoice.number}</h1><p>Amount: ₦${invoice.amountNgn}</p><p>Status: ${invoice.status}</p></body></html>`,
    };
  }
}
