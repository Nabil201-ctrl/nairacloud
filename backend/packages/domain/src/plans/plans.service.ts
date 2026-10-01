import { Injectable } from '@nestjs/common';
import { AppError } from '@nairacloud/common';
import { PlanModel, PlanStatus } from '@nairacloud/mongoose';

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

@Injectable()
export class PlansService {
  listPublic() {
    return PlanModel.find({ status: { $ne: PlanStatus.DISABLED } }).sort({ sortOrder: 1 });
  }

  adminList() {
    return PlanModel.find().sort({ sortOrder: 1 });
  }

  async get(id: string) {
    const plan = await PlanModel.findById(id);
    if (!plan || plan.status === PlanStatus.DISABLED) {
      throw new AppError('NOT_FOUND', 'Plan not found', 404);
    }
    return plan;
  }

  async adminCreate(input: {
    name: string;
    slug?: string;
    description?: string;
    cpu: number;
    ramMb: number;
    storageGb: number;
    priceNgn: number;
    status?: PlanStatus;
  }) {
    const name = input.name.trim();
    if (name.length < 2) throw new AppError('VALIDATION_ERROR', 'Plan name is required', 400);
    const slug = (input.slug?.trim() || slugify(name)).toLowerCase();
    if (!/^[a-z0-9-]{2,48}$/.test(slug)) {
      throw new AppError('VALIDATION_ERROR', 'Slug must be 2-48 chars of a-z, 0-9, and -', 400);
    }
    const clash = await PlanModel.findOne({ $or: [{ name }, { slug }] });
    if (clash)
      throw new AppError('PLAN_EXISTS', 'A plan with that name or slug already exists', 409);
    const max = await PlanModel.findOne().sort({ sortOrder: -1 }).select({ sortOrder: 1 });
    return PlanModel.create({
      name,
      slug,
      description: input.description?.trim() || null,
      cpu: input.cpu,
      ramMb: input.ramMb,
      storageGb: input.storageGb,
      priceNgn: input.priceNgn,
      status: input.status ?? PlanStatus.ACTIVE,
      sortOrder: (max?.sortOrder ?? 0) + 10,
    });
  }

  async adminUpdate(
    id: string,
    patch: Partial<{
      name: string;
      cpu: number;
      ramMb: number;
      storageGb: number;
      priceNgn: number;
      status: PlanStatus;
      description: string;
    }>,
  ) {
    const plan = await PlanModel.findById(id);
    if (!plan) throw new AppError('NOT_FOUND', 'Plan not found', 404);
    await PlanModel.updateOne({ _id: id }, patch);
    return PlanModel.findById(id);
  }
}
