import { Injectable } from '@nestjs/common';
import { AppError } from '@nairacloud/common';
import { PlanStatus, PrismaService } from '@nairacloud/prisma';

@Injectable()
export class PlansService {
  constructor(private readonly prisma: PrismaService) {}

  listPublic() {
    return this.prisma.plan.findMany({
      where: { status: { not: PlanStatus.DISABLED } },
      orderBy: { sortOrder: 'asc' },
    });
  }

  async get(id: string) {
    const plan = await this.prisma.plan.findUnique({ where: { id } });
    if (!plan || plan.status === PlanStatus.DISABLED) {
      throw new AppError('NOT_FOUND', 'Plan not found', 404);
    }
    return plan;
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
