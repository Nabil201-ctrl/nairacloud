import { Injectable } from '@nestjs/common';
import { PrismaService } from '@nairacloud/prisma';

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async all() {
    const rows = await this.prisma.systemSetting.findMany();
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  }

  async patch(entries: Record<string, unknown>) {
    for (const [key, value] of Object.entries(entries)) {
      await this.prisma.systemSetting.upsert({
        where: { key },
        update: { value: value as object },
        create: { key, value: value as object },
      });
    }
    return this.all();
  }
}
