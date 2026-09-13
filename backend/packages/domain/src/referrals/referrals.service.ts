import { Injectable, Logger } from '@nestjs/common';
import { REFERRAL_BONUS_NGN, REFERRAL_CODE_LENGTH } from '@nairacloud/common';
import { PrismaService, ReferralStatus } from '@nairacloud/prisma';
import { WalletService } from '../billing/wallet.service';
import { NotificationsService } from '../notifications/notifications.service';
import { randomBytes } from 'crypto';

@Injectable()
export class ReferralService {
  private readonly logger = new Logger(ReferralService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly wallet: WalletService,
    private readonly notifications: NotificationsService,
  ) {}

  async getReferralStats(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { referral: true },
    });
    if (!user) {
      throw new Error('User not found');
    }

    let referral = user.referral;
    if (!referral) {
      referral = await this.createReferral(user.id);
    }

    const totalSignups = await this.prisma.user.count({
      where: { referredByUserId: user.id },
    });

    const paidCount = await this.prisma.referralHistory.count({
      where: { referral: { userId }, status: ReferralStatus.PAID_OUT },
    });

    const conversionRate = totalSignups > 0 ? Math.round((paidCount / totalSignups) * 100) : 0;

    const history = await this.prisma.referralHistory.findMany({
      where: { referral: { userId } },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        email: true,
        amount: true,
        status: true,
        createdAt: true,
      },
    });

    const formattedHistory = history.map((h) => ({
      id: h.id,
      user: maskEmail(h.email ?? ''),
      status: formatStatus(h.status),
      amount: h.amount,
      date: h.createdAt.toISOString(),
    }));

    return {
      referralCode: referral.code,
      stats: {
        totalSignups,
        conversionRate,
        totalEarned: referral.totalEarned,
      },
      history: formattedHistory,
    };
  }

  private async createReferral(userId: string) {
    const code = await this.generateUniqueCode();
    return this.prisma.referral.create({
      data: { userId, code },
    });
  }

  private async generateUniqueCode(): Promise<string> {
    const pool = 'abcdefghijklmnopqrstuvwxyz0123456789';
    for (let attempt = 0; attempt < 5; attempt++) {
      const bytes = randomBytes(REFERRAL_CODE_LENGTH);
      let code = '';
      for (let i = 0; i < REFERRAL_CODE_LENGTH; i++) {
        code += pool[bytes[i] % pool.length];
      }
      const exists = await this.prisma.referral.findUnique({ where: { code } });
      if (!exists) return code;
    }
    // Fallback: use randomBytes directly as hex
    return randomBytes(4).toString('hex');
  }

  async validateReferralCode(code: string) {
    return this.prisma.referral.findUnique({
      where: { code },
      include: { user: { select: { id: true, email: true, name: true } } },
    });
  }

  async processReferralSignup(userId: string, referralCode?: string) {
    if (!referralCode) return;

    const referral = await this.prisma.referral.findUnique({
      where: { code: referralCode },
      include: { user: true },
    });
    if (!referral || referral.userId === userId) return;

    const referredUser = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!referredUser) return;

    await this.prisma.user.update({
      where: { id: userId },
      data: { referredByUserId: referral.userId },
    });

    await this.prisma.referral.update({
      where: { id: referral.id },
      data: {
        totalSignups: { increment: 1 },
        history: {
          create: {
            referredId: userId,
            email: referredUser.email,
            amount: REFERRAL_BONUS_NGN,
            status: ReferralStatus.PENDING,
          },
        },
      },
    });

    await this.notifications.enqueueInApp(
      referral.userId,
      'referral.signup',
      'New referral signup!',
      `Someone signed up using your referral code.`,
      { referralCode },
    );
  }

  async creditReferral(userId: string) {
    const referral = await this.prisma.referral.findUnique({
      where: { userId },
      include: { history: { where: { status: ReferralStatus.PENDING } } },
    });
    if (!referral || referral.history.length === 0) return;

    for (const entry of referral.history) {
      const ref = `referral_credit_${entry.id}`;
      await this.wallet.creditToUser(
        userId,
        REFERRAL_BONUS_NGN,
        ref,
        'Referral bonus - wallet credited',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      for (const entry of referral.history) {
        await tx.referralHistory.update({
          where: { id: entry.id },
          data: { status: ReferralStatus.PAID_OUT },
        });
      }
      await tx.referral.update({
        where: { id: referral.id },
        data: {
          totalEarned: { increment: REFERRAL_BONUS_NGN * referral.history.length },
        },
      });
    });
  }
}

function maskEmail(email: string): string {
  if (!email) return '';
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  const masked = local.length > 2 ? `${local.slice(0, 2)}***` : `${local[0]}***`;
  return `${masked}@${domain}`;
}

function formatStatus(status: string): string {
  return status === 'PAID_OUT'
    ? 'Paid Out'
    : status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();
}
