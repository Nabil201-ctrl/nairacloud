import { Injectable } from '@nestjs/common';
import { AppError, paginationMeta } from '@nairacloud/common';
import { InvoiceModel } from '@nairacloud/mongoose';

@Injectable()
export class InvoicesService {
  async listForUser(userId: string, page: number, limit: number) {
    const where = { userId };
    const [total, items] = await Promise.all([
      InvoiceModel.countDocuments(where),
      InvoiceModel.find(where)
        .sort({ createdAt: 'desc' })
        .skip((page - 1) * limit)
        .limit(limit),
    ]);
    return { items, meta: paginationMeta(page, limit, total) };
  }

  async getForUser(userId: string, id: string) {
    const invoice = await InvoiceModel.findOne({ _id: id, userId });
    if (!invoice) throw new AppError('NOT_FOUND', 'Invoice not found', 404);
    return invoice;
  }

  async pdf(userId: string, id: string) {
    const invoice = await InvoiceModel.findOne({ _id: id, userId });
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
