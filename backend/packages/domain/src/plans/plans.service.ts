import { Injectable } from '@nestjs/common';
import { ALLOWED_IMAGES, AppError } from '@nairacloud/common';
import { NodeModel, NodeStatus, PlanModel, PlanStatus } from '@nairacloud/mongoose';

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

@Injectable()
export class PlansService {
  private async catalogExtras() {
    const regions = await NodeModel.distinct('region', {
      status: { $in: [NodeStatus.ONLINE, NodeStatus.DEGRADED, NodeStatus.DRAINING] },
      region: { $nin: [null, ''] },
    });
    const locations = (regions as string[]).filter(Boolean).sort();
    return {
      billingCycle: 'monthly' as const,
      currency: 'USD' as const,
      bandwidth: 'unmetered' as const,
      osOptions: [...ALLOWED_IMAGES],
      locations: locations.length ? locations : ['eu-central'],
    };
  }

  private enrichPlan(
    plan: Record<string, unknown>,
    extras: Awaited<ReturnType<PlansService['catalogExtras']>>,
    region?: string,
  ) {
    const base = typeof plan.priceNgn === 'number' ? plan.priceNgn : 0;
    const regionPrices = this.normalizeRegionPrices(plan.regionPrices);
    const resolved =
      region && regionPrices[region] !== undefined ? regionPrices[region] : base;
    return {
      ...plan,
      ...extras,
      basePriceNgn: base,
      regionPrices,
      priceNgn: resolved,
      ...(region ? { region } : {}),
    };
  }

  /** Mongoose Maps survive toJSON as objects, but accept either shape here. */
  private normalizeRegionPrices(value: unknown): Record<string, number> {
    const out: Record<string, number> = {};
    if (value instanceof Map) {
      for (const [k, v] of value) {
        if (typeof v === 'number') out[String(k)] = v;
      }
    } else if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (typeof v === 'number') out[k] = v;
      }
    }
    return out;
  }

  async listPublic(region?: string) {
    const [plans, extras] = await Promise.all([
      PlanModel.find({ status: { $ne: PlanStatus.DISABLED } }).sort({ sortOrder: 1 }),
      this.catalogExtras(),
    ]);
    return plans.map((p) =>
      this.enrichPlan(p.toJSON() as Record<string, unknown>, extras, region),
    );
  }

  adminList() {
    return PlanModel.find().sort({ sortOrder: 1 });
  }

  async get(id: string, region?: string) {
    const plan = await PlanModel.findById(id);
    if (!plan || plan.status === PlanStatus.DISABLED) {
      throw new AppError('NOT_FOUND', 'Plan not found', 404);
    }
    const extras = await this.catalogExtras();
    return this.enrichPlan(plan.toJSON() as Record<string, unknown>, extras, region);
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
