import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AppError,
  MIN_WALLET_FUND_NGN,
  WALLET_PENDING_EXPIRY_HOURS,
  randomToken,
} from '@nairacloud/common';
import { Prisma, PrismaService } from '@nairacloud/prisma';
import { PaystackClient, type PaystackVerifyResult } from './paystack.client';

const TERMINAL_FAIL_STATUSES = new Set(['failed', 'abandoned', 'reversed']);
const ASYNC_PENDING_STATUSES = new Set(['pending', 'ongoing', 'processing', 'queued']);

type TxClient = Prisma.TransactionClient;

export type DeductInTxParams = {
  userId: string;
  amountNgn: number;
  reference: string;
  description: string;
};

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
    if (amountNgn < MIN_WALLET_FUND_NGN) {
      throw new AppError(
        'INVALID_AMOUNT',
        `Minimum funding amount is ₦${MIN_WALLET_FUND_NGN.toLocaleString('en-NG')}`,
        400,
      );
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
      return { status: 'SUCCESS' as const, balance: await this.currentBalance(userId) };
    }
    if (tx.status === 'FAILED') {
      throw new AppError('FUNDING_FAILED', 'Funding failed', 400);
    }

    const verified = await this.paystack.verify(reference);
    const outcome = await this.applyVerifiedFunding(reference, verified, tx.amount);
    if (outcome === 'SUCCESS') {
      return { status: 'SUCCESS' as const, balance: await this.currentBalance(userId) };
    }
    if (outcome === 'PENDING') {
      return { status: 'PENDING' as const, balance: await this.currentBalance(userId) };
    }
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
    await this.applyVerifiedFunding(reference, verified, tx.amount);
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

  /** Mark stale PENDING wallet_fund_* rows as FAILED (24h default). */
  async expirePendingFunding(olderThanHours = WALLET_PENDING_EXPIRY_HOURS): Promise<number> {
    const cutoff = new Date(Date.now() - olderThanHours * 3600_000);
    const result = await this.prisma.walletTransaction.updateMany({
      where: {
        status: 'PENDING',
        type: 'CREDIT',
        reference: { startsWith: 'wallet_fund_' },
        createdAt: { lt: cutoff },
      },
      data: {
        status: 'FAILED',
        metadata: { reason: 'expired' } as Prisma.InputJsonValue,
      },
    });
    if (result.count > 0) {
      this.logger.log(`wallet.expire_pending count=${result.count} olderThanHours=${olderThanHours}`);
    }
    return result.count;
  }

  /**
   * Direct SUCCESS credit (referrals, admin adjust). Idempotent on unique `reference`.
   */
  async creditToUser(userId: string, amountNgn: number, reference: string, description: string) {
    if (amountNgn <= 0) return;
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.walletTransaction.findUnique({ where: { reference } });
      if (existing?.status === 'SUCCESS') return;

      await tx.wallet.upsert({
        where: { userId },
        update: {},
        create: { userId, balance: 0 },
      });

      if (existing) {
        const flipped = await tx.walletTransaction.updateMany({
          where: { reference, status: 'PENDING' },
          data: { status: 'SUCCESS', description },
        });
        if (flipped.count !== 1) return;
      } else {
        try {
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
        } catch (err) {
          if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
            return;
          }
          throw err;
        }
      }

      await tx.wallet.update({
        where: { userId },
        data: { balance: { increment: amountNgn } },
      });
    });
  }

  /**
   * One-shot spend with a fresh `wallet_debit_*` reference.
   */
  async deduct(userId: string, amountNgn: number, description: string): Promise<boolean> {
    if (amountNgn <= 0) return false;
    const reference = `wallet_debit_${randomToken(8)}`;
    return this.prisma.$transaction((tx) =>
      this.deductInTx(tx, { userId, amountNgn, reference, description }),
    );
  }

  /**
   * Conditional debit inside an outer transaction. Deterministic `reference` makes
   * renewals/create idempotent (SUCCESS with same ref → true, no second decrement).
   */
  async deductInTx(tx: TxClient, params: DeductInTxParams): Promise<boolean> {
    const { userId, amountNgn, reference, description } = params;
    if (amountNgn <= 0) return false;

    const existing = await tx.walletTransaction.findUnique({ where: { reference } });
    if (existing?.status === 'SUCCESS' && existing.type === 'DEBIT') {
      return true;
    }
    if (existing) {
      this.logger.warn(`deductInTx: unexpected existing tx ${reference} status=${existing.status}`);
      return false;
    }

    await tx.wallet.upsert({
      where: { userId },
      update: {},
      create: { userId, balance: 0 },
    });

    // Atomic conditional debit (Mongo-safe): only succeeds when balance >= amount.
    const updated = await tx.wallet.updateMany({
      where: { userId, balance: { gte: amountNgn } },
      data: { balance: { decrement: amountNgn } },
    });
    if (updated.count !== 1) return false;

    try {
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
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        // Concurrent insert with same deterministic ref — treat as already debited.
        return true;
      }
      throw err;
    }

    return true;
  }

  private requireAmountMatch(): boolean {
    const raw = this.config.get<string | boolean>('WALLET_REQUIRE_AMOUNT_MATCH');
    if (raw === undefined || raw === null || raw === '') return true;
    if (typeof raw === 'boolean') return raw;
    return String(raw).toLowerCase() !== 'false';
  }

  private async applyVerifiedFunding(
    reference: string,
    verified: PaystackVerifyResult,
    expectedAmountNgn: number,
  ): Promise<'SUCCESS' | 'PENDING' | 'FAILED'> {
    const status = (verified.status ?? '').toLowerCase();
    const expectedKobo = expectedAmountNgn * 100;
    const paidKobo = verified.amount;

    if (status === 'success') {
      const currencyOk = !verified.currency || verified.currency.toUpperCase() === 'NGN';
      const amountOk = paidKobo === expectedKobo;
      if (!amountOk || !currencyOk) {
        if (!this.requireAmountMatch()) {
          this.logger.error(
            `wallet.credit.amount_mismatch (kill-switch off) ref=${reference} expected=${expectedKobo} paid=${paidKobo} currency=${verified.currency}`,
          );
        } else {
          this.logger.error(
            `wallet.credit.amount_mismatch ref=${reference} expected=${expectedKobo} paid=${paidKobo} currency=${verified.currency}`,
          );
          await this.markFundingFailed(reference, {
            reason: 'amount_mismatch',
            expectedKobo,
            paidKobo,
            currency: verified.currency ?? null,
            channel: verified.channel ?? null,
          });
          return 'FAILED';
        }
      }

      await this.creditFromPending(reference, {
        channel: verified.channel ?? null,
        paidKobo,
        paidAt: verified.paid_at ?? null,
        fees: verified.fees ?? null,
      });
      return 'SUCCESS';
    }

    if (TERMINAL_FAIL_STATUSES.has(status)) {
      await this.markFundingFailed(reference, { reason: status });
      return 'FAILED';
    }

    if (ASYNC_PENDING_STATUSES.has(status) || !status) {
      this.logger.log(`wallet.verify.pending ref=${reference} status=${status || 'unknown'}`);
      return 'PENDING';
    }

    // Unknown non-terminal status — leave PENDING so webhook can complete later.
    this.logger.warn(`wallet.verify.unknown_status ref=${reference} status=${status}`);
    return 'PENDING';
  }

  /**
   * Normative order: flip PENDING→SUCCESS first, then increment balance.
   * Concurrent callers with the same reference credit at most once.
   */
  private async creditFromPending(
    reference: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const flipped = await tx.walletTransaction.updateMany({
        where: { reference, status: 'PENDING' },
        data: {
          status: 'SUCCESS',
          metadata: metadata as Prisma.InputJsonValue,
        },
      });
      if (flipped.count !== 1) return;

      const row = await tx.walletTransaction.findUniqueOrThrow({
        where: { reference },
        include: { wallet: true },
      });

      await tx.wallet.update({
        where: { userId: row.wallet.userId },
        data: { balance: { increment: row.amount } },
      });
    });
  }

  private async markFundingFailed(
    reference: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await this.prisma.walletTransaction.updateMany({
      where: { reference, status: 'PENDING' },
      data: {
        status: 'FAILED',
        metadata: metadata as Prisma.InputJsonValue,
      },
    });
  }

  private async currentBalance(userId: string): Promise<number> {
    const wallet = await this.prisma.wallet.findUnique({
      where: { userId },
      select: { balance: true },
    });
    return wallet?.balance ?? 0;
  }
}
