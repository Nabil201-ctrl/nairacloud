import { Injectable, Logger } from '@nestjs/common';
import { REFERRAL_BONUS_NGN, REFERRAL_CODE_LENGTH } from '@nairacloud/common';
import {
  ReferralHistoryModel,
  ReferralModel,
  ReferralStatus,
  UserModel,
} from '@nairacloud/mongoose';
import { WalletService } from '../billing/wallet.service';
import { NotificationsService } from '../notifications/notifications.service';
import { randomBytes } from 'crypto';

@Injectable()
export class ReferralService {
  private readonly logger = new Logger(ReferralService.name);

  constructor(
    private readonly wallet: WalletService,
    private readonly notifications: NotificationsService,
  ) {}

  async getReferralStats(userId: string) {
    const user = await UserModel.findOne({ _id: userId });
    if (!user) {
      throw new Error('User not found');
    }

    let referral = await ReferralModel.findOne({ userId });
    if (!referral) {
      referral = await this.createReferral(user.id);
    }

    const totalSignups = await UserModel.countDocuments({ referredByUserId: user.id });

    const paidCount = await ReferralHistoryModel.countDocuments({
      referralId: referral.id,
      status: ReferralStatus.PAID_OUT,
    });

    const conversionRate = totalSignups > 0 ? Math.round((paidCount / totalSignups) * 100) : 0;

    const history = await ReferralHistoryModel.find({ referralId: referral.id })
      .sort({ createdAt: -1 })
      .limit(50);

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
    return ReferralModel.create({ userId, code });
  }

  private async generateUniqueCode(): Promise<string> {
    const pool = 'abcdefghijklmnopqrstuvwxyz0123456789';
    for (let attempt = 0; attempt < 5; attempt++) {
      const bytes = randomBytes(REFERRAL_CODE_LENGTH);
      let code = '';
      for (let i = 0; i < REFERRAL_CODE_LENGTH; i++) {
        code += pool[bytes[i] % pool.length];
      }
      const exists = await ReferralModel.findOne({ code });
      if (!exists) return code;
    }
    // Fallback: use randomBytes directly as hex
    return randomBytes(4).toString('hex');
  }

  async validateReferralCode(code: string) {
    const referral = await ReferralModel.findOne({ code });
    if (!referral) return null;
    const user = await UserModel.findOne({ _id: referral.userId });
    return {
      ...referral.toJSON(),
      user: user ? { id: user.id, email: user.email, name: user.name ?? null } : null,
    };
  }

  async processReferralSignup(userId: string, referralCode?: string) {
    if (!referralCode) return;

    const referral = await ReferralModel.findOne({ code: referralCode });
    if (!referral || referral.userId === userId) return;

    const referredUser = await UserModel.findOne({ _id: userId });
    if (!referredUser) return;

    await UserModel.updateOne({ _id: userId }, { $set: { referredByUserId: referral.userId } });

    await ReferralModel.updateOne({ _id: referral.id }, { $inc: { totalSignups: 1 } });
    await ReferralHistoryModel.create({
      referralId: referral.id,
      referredId: userId,
      email: referredUser.email,
      amount: REFERRAL_BONUS_NGN,
      status: ReferralStatus.PENDING,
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
    const referral = await ReferralModel.findOne({ userId });
    if (!referral) return;
    const history = await ReferralHistoryModel.find({
      referralId: referral.id,
      status: ReferralStatus.PENDING,
    });
    if (history.length === 0) return;

    for (const entry of history) {
      const ref = `referral_credit_${entry.id}`;
      await this.wallet.creditToUser(
        userId,
        REFERRAL_BONUS_NGN,
        ref,
        'Referral bonus - wallet credited',
      );
    }

    await ReferralHistoryModel.updateMany(
      { referralId: referral.id, status: ReferralStatus.PENDING },
      { $set: { status: ReferralStatus.PAID_OUT } },
    );
    await ReferralModel.updateOne(
      { _id: referral.id },
      { $inc: { totalEarned: REFERRAL_BONUS_NGN * history.length } },
    );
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
