import { Injectable } from '@nestjs/common';
import { AppError } from '@nairacloud/common';
import { PlanStatus, PrismaService } from '@nairacloud/prisma';

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

@Injectable()
export class PlansService {
  constructor(private readonly prisma: PrismaService) {}

  listPublic() {
    return this.prisma.plan.findMany({
      where: { status: { not: PlanStatus.DISABLED } },
      orderBy: { sortOrder: 'asc' },
    });
  }

  adminList() {
    return this.prisma.plan.findMany({ orderBy: { sortOrder: 'asc' } });
  }

  async get(id: string) {
    const plan = await this.prisma.plan.findUnique({ where: { id } });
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
    const clash = await this.prisma.plan.findFirst({
      where: { OR: [{ name }, { slug }] },
    });
    if (clash) throw new AppError('PLAN_EXISTS', 'A plan with that name or slug already exists', 409);
    const maxSort = await this.prisma.plan.aggregate({ _max: { sortOrder: true } });
    return this.prisma.plan.create({
      data: {
        name,
        slug,
        description: input.description?.trim() || null,
        cpu: input.cpu,
        ramMb: input.ramMb,
        storageGb: input.storageGb,
        priceNgn: input.priceNgn,
        status: input.status ?? PlanStatus.ACTIVE,
        sortOrder: (maxSort._max.sortOrder ?? 0) + 10,
      },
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
    const plan = await this.prisma.plan.findUnique({ where: { id } });
    if (!plan) throw new AppError('NOT_FOUND', 'Plan not found', 404);
    return this.prisma.plan.update({ where: { id }, data: patch });
  }
}
