import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppError, QUEUES, randomToken } from '@nairacloud/common';
import { PrismaService } from '@nairacloud/prisma';
import { PaystackClient } from './paystack.client';

@Injectable()
export class WalletService {
  private readonly logger = new Logger(WalletService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly paystack: PaystackClient,
    private readonly config: ConfigService,
  ) {}

  async getWallet(userId: string) {
    const wallet = await this.prisma.wallet.upsert({
      where: { userId },
      update: {},
      create: { userId, balance: 0 },
      include: {
        transactions: {
          orderBy: { createdAt: 'desc' },
          take: 50,
        },
      },
    });

    const transactions = wallet.transactions.map((tx) => ({
      id: tx.id,
      amount: tx.amount,
      type: tx.type,
      status: tx.status,
      reference: tx.reference,
      description: tx.description,
      date: tx.createdAt.toISOString(),
    }));

    return {
      balance: wallet.balance,
      transactions,
    };
  }

  async fundWallet(userId: string, amountNgn: number) {
    if (amountNgn < 100) {
      throw new AppError('INVALID_AMOUNT', 'Minimum funding amount is ₦100', 400);
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError('NOT_FOUND', 'User not found', 404);

    const reference = `wallet_fund_${randomToken(8)}`;
    const amountKobo = amountNgn * 100;

    await this.prisma.$transaction(async (tx) => {
      await tx.wallet.upsert({
        where: { userId },
        update: {},
        create: { userId, balance: 0 },
      });
      await tx.walletTransaction.create({
        data: {
          wallet: { connect: { userId } },
          amount: amountNgn,
          type: 'CREDIT',
          status: 'PENDING',
          reference,
          description: 'Wallet funding',
        },
      });
    });

    const init = await this.paystack.initialize({
      email: user.email,
      amountKobo,
      reference,
      callbackUrl: `${this.config.get('FRONTEND_URL')}/billing/wallet-callback`,
      metadata: { userId, purpose: 'wallet_fund' },
    });

    return {
      checkoutUrl: init.authorization_url,
      reference,
    };
  }

  async verifyFunding(userId: string, reference: string) {
    const tx = await this.prisma.walletTransaction.findFirst({
      where: { reference, wallet: { userId } },
    });
    if (!tx) throw new AppError('NOT_FOUND', 'Funding transaction not found', 404);
    if (tx.status === 'SUCCESS') {
      return { status: 'SUCCESS', balance: await this.currentBalance(userId) };
    }
    if (tx.status === 'FAILED') {
      throw new AppError('FUNDING_FAILED', 'Funding failed', 400);
    }

    const verified = await this.paystack.verify(reference);
    if (verified.status === 'success') {
      await this.credit(userId, tx.amount, reference, 'Wallet funding via Paystack');
      return { status: 'SUCCESS', balance: await this.currentBalance(userId) };
    }
    await this.prisma.walletTransaction.update({
      where: { id: tx.id },
      data: { status: 'FAILED' },
    });
    throw new AppError('FUNDING_FAILED', 'Payment could not be verified', 400);
  }

  async processWalletWebhook(reference: string) {
    const tx = await this.prisma.walletTransaction.findUnique({
      where: { reference },
      include: { wallet: true },
    });
    if (!tx) {
      this.logger.warn(`wallet webhook: no tx for reference ${reference}`);
      return;
    }
    if (tx.status === 'SUCCESS') return;

    const verified = await this.paystack.verify(reference);
    if (verified.status === 'success') {
      await this.credit(
        tx.wallet.userId,
        tx.amount,
        reference,
        'Wallet funding via Paystack webhook',
      );
    }
  }

  async failFunding(reference: string) {
    const tx = await this.prisma.walletTransaction.findUnique({
      where: { reference },
    });
    if (!tx) {
      this.logger.warn(`failFunding: no tx for reference ${reference}`);
      return;
    }
    if (tx.status !== 'PENDING') return;
    await this.prisma.walletTransaction.update({
      where: { reference },
      data: { status: 'FAILED' },
    });
  }

  async creditToUser(userId: string, amountNgn: number, reference: string, description: string) {
    await this.credit(userId, amountNgn, reference, description);
  }

  private async credit(userId: string, amountNgn: number, reference: string, description: string) {
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.walletTransaction.findUnique({ where: { reference } });
      if (existing && existing.status === 'SUCCESS') return;

      await tx.wallet.update({
        where: { userId },
        data: { balance: { increment: amountNgn } },
      });

      if (existing) {
        await tx.walletTransaction.update({
          where: { reference },
          data: { status: 'SUCCESS' },
        });
      } else {
        await tx.walletTransaction.create({
          data: {
            wallet: { connect: { userId } },
            amount: amountNgn,
            type: 'CREDIT',
            status: 'SUCCESS',
            reference,
            description,
          },
        });
      }
    });
  }

  async deduct(userId: string, amountNgn: number, description: string) {
    const wallet = await this.prisma.wallet.findUnique({
      where: { userId },
      select: { balance: true },
    });
    if (!wallet || wallet.balance < amountNgn) {
      return false;
    }

    const reference = `wallet_debit_${randomToken(8)}`;
    await this.prisma.$transaction(async (tx) => {
      await tx.wallet.update({
        where: { userId },
        data: { balance: { decrement: amountNgn } },
      });
      await tx.walletTransaction.create({
        data: {
          wallet: { connect: { userId } },
          amount: amountNgn,
          type: 'DEBIT',
          status: 'SUCCESS',
          reference,
          description,
        },
      });
    });
    return true;
  }

  private async currentBalance(userId: string): Promise<number> {
    const wallet = await this.prisma.wallet.findUnique({
      where: { userId },
      select: { balance: true },
    });
    return wallet?.balance ?? 0;
  }
}
