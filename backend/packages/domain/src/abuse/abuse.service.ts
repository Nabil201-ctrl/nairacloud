import { Injectable } from '@nestjs/common';
import { AppError, paginationMeta } from '@nairacloud/common';
import { AbuseCaseModel, AbuseStatus, InstanceModel, UserModel } from '@nairacloud/mongoose';

@Injectable()
export class AbuseService {
  async flag(dto: {
    instanceId?: string;
    userId?: string;
    reason: string;
    evidence?: object;
  }) {
    return AbuseCaseModel.create(dto);
  }

  async list(page: number, limit: number) {
    const where = { status: AbuseStatus.OPEN };
    const [total, items] = await Promise.all([
      AbuseCaseModel.countDocuments(where),
      AbuseCaseModel.find(where).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    ]);
    const instanceIds = items.map((i) => i.instanceId).filter(Boolean) as string[];
    const userIds = items.map((i) => i.userId).filter(Boolean) as string[];
    const [instances, users] = await Promise.all([
      InstanceModel.find({ _id: { $in: instanceIds } }),
      UserModel.find({ _id: { $in: userIds } }),
    ]);
    const instanceById = new Map(instances.map((i) => [i.id, i]));
    const userById = new Map(users.map((u) => [u.id, u]));
    const rows = items.map((c) => {
      const row = c.toJSON() as any;
      row.instance = c.instanceId ? instanceById.get(c.instanceId) ?? null : null;
      const u = c.userId ? userById.get(c.userId) : null;
      row.user = u
        ? { id: u.id, email: u.email }
        : null;
      return row;
    });
    return { items: rows, meta: paginationMeta(page, limit, total) };
  }

  async resolve(id: string, resolvedBy: string, status: 'RESOLVED' | 'DISMISSED' = 'RESOLVED') {
    const row = await AbuseCaseModel.findById(id);
    if (!row) throw new AppError('NOT_FOUND', 'Abuse case not found', 404);
    await AbuseCaseModel.updateOne(
      { _id: id },
      { status, resolvedAt: new Date(), resolvedBy },
    );
    return AbuseCaseModel.findById(id);
  }
}