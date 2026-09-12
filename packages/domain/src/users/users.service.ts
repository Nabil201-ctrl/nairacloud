import { Injectable } from '@nestjs/common';
import { AppError } from '@nairacloud/common';
import { PrismaService, UserStatus } from '@nairacloud/prisma';
import { AuthService } from '../auth/auth.service';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  async getMe(userId: string) {
    return this.auth.me(userId);
  }

  async updateMe(userId: string, patch: { name?: string }) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { name: patch.name },
    });
    return { id: user.id, email: user.email, name: user.name };
  }

  async getNotificationSettings(userId: string) {
    return this.prisma.notificationSettings.upsert({
      where: { userId },
      update: {},
      create: { userId },
    });
  }

  async updateNotificationSettings(
    userId: string,
    patch: Partial<{
      emailInstanceAlerts: boolean;
      emailBillingAlerts: boolean;
      emailMarketing: boolean;
      inAppAlerts: boolean;
    }>,
  ) {
    await this.getNotificationSettings(userId);
    return this.prisma.notificationSettings.update({ where: { userId }, data: patch });
  }

  async deleteMe(userId: string) {
    const active = await this.prisma.instance.count({
      where: { userId, deletedAt: null, status: { notIn: ['DELETED', 'DELETING'] } },
    });
    if (active > 0) {
      throw new AppError(
        'HAS_ACTIVE_INSTANCES',
        'Delete or cancel all instances before deleting your account',
        409,
      );
    }
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { status: UserStatus.DELETED, deletedAt: new Date(), email: `deleted+${userId}@invalid` },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
      this.prisma.apiKey.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    return { message: 'Account deleted' };
  }
}
