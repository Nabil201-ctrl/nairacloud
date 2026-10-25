import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AppError,
  MIN_WALLET_FUND_NGN,
  WALLET_PENDING_EXPIRY_HOURS,
  randomToken,
} from '@nairacloud/common';
import type { ClientSession } from '@nairacloud/mongoose';
import {
  MongooseService,
  UserModel,
  WalletModel,
  WalletTransactionModel,
} from '@nairacloud/mongoose';
import { PaystackClient, type PaystackVerifyResult } from './paystack.client';

const TERMINAL_FAIL_STATUSES = new Set(['failed', 'abandoned', 'reversed']);
const ASYNC_PENDING_STATUSES = new Set(['pending', 'ongoing', 'processing', 'queued']);

export type Tx = ClientSession;

export type DeductInTxParams = {
  userId: string;
  amountNgn: number;
  reference: string;
  description: string;
};

const isDuplicateKey = (err: unknown): boolean =>
  typeof err === 'object' && err !== null && (err as { code?: number | string }).code === 11000;

@Injectable()
export class WalletService {
  private readonly logger = new Logger(WalletService.name);

  constructor(
    private readonly db: MongooseService,
    private readonly paystack: PaystackClient,
    private readonly config: ConfigService,
  ) {}

  async getWallet(userId: string) {
    const wallet = await WalletModel.findOneAndUpdate(
      { userId },
      { $setOnInsert: { userId, balance: 0 } },
      { upsert: true, new: true },
    );

    const txs = await WalletTransactionModel.find({ walletId: wallet.id })
      .sort({ createdAt: -1 })
      .limit(50);

    const transactions = txs.map((tx) => ({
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
    if (!Number.isInteger(amountNgn) || amountNgn < MIN_WALLET_FUND_NGN) {
      throw new AppError(
        'INVALID_AMOUNT',
        `Minimum funding amount is ₦${MIN_WALLET_FUND_NGN.toLocaleString('en-NG')}`,
        400,
      );
    }

    const user = await UserModel.findOne({ _id: userId });
    if (!user) throw new AppError('NOT_FOUND', 'User not found', 404);
    const email = user.email?.trim();
    if (!email) {
      throw new AppError(
        'EMAIL_REQUIRED',
        'Add an email address to your account before funding your wallet',
        400,
      );
    }

    const reference = `wallet_fund_${randomToken(8)}`;
    const amountKobo = amountNgn * 100;

    await this.db.withTransaction(async (session) => {
      const wallet = await WalletModel.findOneAndUpdate(
        { userId },
        { $setOnInsert: { userId, balance: 0 } },
        { upsert: true, new: true, session },
      );
      await WalletTransactionModel.create(
        [
          {
            walletId: wallet.id,
            amount: amountNgn,
            type: 'CREDIT',
            status: 'PENDING',
            reference,
            description: 'Wallet funding',
          },
        ],
        { session },
      );
    });

    try {
      const init = await this.paystack.initialize({
        email,
        amountKobo,
        reference,
        callbackUrl: this.frontendUrl('/billing/wallet-callback'),
        metadata: { userId, purpose: 'wallet_fund' },
      });

      return {
        checkoutUrl: init.authorization_url,
        reference,
      };
    } catch (error) {
      await WalletTransactionModel.updateOne(
        { reference, status: 'PENDING' },
        { $set: { status: 'FAILED' } },
      ).catch((cleanupError: unknown) => {
        this.logger.error(`Failed to mark wallet funding ${reference} as FAILED`, cleanupError);
      });
      throw error;
    }
  }

  private frontendUrl(path: string): string | undefined {
    const base = (this.config.get<string>('FRONTEND_URL') ?? '').trim().replace(/\/+$/, '');
    return base ? `${base}${path}` : undefined;
  }

  async verifyFunding(userId: string, reference: string) {
    const tx = await WalletTransactionModel.findOne({ reference });
    if (!tx) throw new AppError('NOT_FOUND', 'Funding transaction not found', 404);
    const wallet = await WalletModel.findOne({ _id: tx.walletId });
    if (!wallet || wallet.userId !== userId) {
      throw new AppError('NOT_FOUND', 'Funding transaction not found', 404);
    }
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
    const tx = await WalletTransactionModel.findOne({ reference });
    if (!tx) {
      this.logger.warn(`wallet webhook: no tx for reference ${reference}`);
      return;
    }
    if (tx.status === 'SUCCESS') return;

    const verified = await this.paystack.verify(reference);
    await this.applyVerifiedFunding(reference, verified, tx.amount);
  }

  async failFunding(reference: string) {
    const tx = await WalletTransactionModel.findOne({ reference });
    if (!tx) {
      this.logger.warn(`failFunding: no tx for reference ${reference}`);
      return;
    }
    if (tx.status !== 'PENDING') return;
    await WalletTransactionModel.updateOne({ reference }, { $set: { status: 'FAILED' } });
  }

  /** Mark stale PENDING wallet_fund_* rows as FAILED (24h default). */
  async expirePendingFunding(olderThanHours = WALLET_PENDING_EXPIRY_HOURS): Promise<number> {
    const cutoff = new Date(Date.now() - olderThanHours * 3600_000);
    const result = await WalletTransactionModel.updateMany(
      {
        status: 'PENDING',
        type: 'CREDIT',
        reference: { $regex: /^wallet_fund_/ },
        createdAt: { $lt: cutoff },
      },
      { $set: { status: 'FAILED', metadata: { reason: 'expired' } } },
    );
    if (result.modifiedCount > 0) {
      this.logger.log(
        `wallet.expire_pending count=${result.modifiedCount} olderThanHours=${olderThanHours}`,
      );
    }
    return result.modifiedCount;
  }

  /**
   * Direct SUCCESS credit (referrals, admin adjust). Idempotent on unique `reference`.
   */
  async creditToUser(userId: string, amountNgn: number, reference: string, description: string) {
    if (amountNgn <= 0) return;
    await this.db.withTransaction(async (session) => {
      const existing = await WalletTransactionModel.findOne({ reference }).session(session);
      if (existing?.status === 'SUCCESS') return;

      const wallet = await WalletModel.findOneAndUpdate(
        { userId },
        { $setOnInsert: { userId, balance: 0 } },
        { upsert: true, new: true, session },
      );

      if (existing) {
        const flipped = await WalletTransactionModel.updateMany(
          { reference, status: 'PENDING' },
          { $set: { status: 'SUCCESS', description } },
        ).session(session);
        if (flipped.modifiedCount !== 1) return;
      } else {
        try {
          await WalletTransactionModel.create(
            [
              {
                walletId: wallet.id,
                amount: amountNgn,
                type: 'CREDIT',
                status: 'SUCCESS',
                reference,
                description,
              },
            ],
            { session },
          );
        } catch (err) {
          if (isDuplicateKey(err)) {
            return;
          }
          throw err;
        }
      }

      await WalletModel.updateOne({ userId }, { $inc: { balance: amountNgn } }).session(session);
    });
  }

  /**
   * One-shot spend with a fresh `wallet_debit_*` reference.
   */
  async deduct(userId: string, amountNgn: number, description: string): Promise<boolean> {
    if (amountNgn <= 0) return false;
    const reference = `wallet_debit_${randomToken(8)}`;
    return this.db.withTransaction((session) =>
      this.deductInTx(session, { userId, amountNgn, reference, description }),
    );
  }

  /**
   * Conditional debit inside an outer transaction. Deterministic `reference` makes
   * renewals/create idempotent (SUCCESS with same ref → true, no second decrement).
   */
  async deductInTx(session: Tx, params: DeductInTxParams): Promise<boolean> {
    const { userId, amountNgn, reference, description } = params;
    if (amountNgn <= 0) return false;

    const existing = await WalletTransactionModel.findOne({ reference }).session(session);
    if (existing?.status === 'SUCCESS' && existing.type === 'DEBIT') {
      return true;
    }
    if (existing) {
      this.logger.warn(`deductInTx: unexpected existing tx ${reference} status=${existing.status}`);
      return false;
    }

    const wallet = await WalletModel.findOneAndUpdate(
      { userId },
      { $setOnInsert: { userId, balance: 0 } },
      { upsert: true, new: true, session },
    );

    // Atomic conditional debit (Mongo-safe): only succeeds when balance >= amount.
    const updated = await WalletModel.updateOne(
      { userId, balance: { $gte: amountNgn } },
      { $inc: { balance: -amountNgn } },
    ).session(session);
    if (updated.modifiedCount !== 1) return false;

    try {
      await WalletTransactionModel.create(
        [
          {
            walletId: wallet.id,
            amount: amountNgn,
            type: 'DEBIT',
            status: 'SUCCESS',
            reference,
            description,
          },
        ],
        { session },
      );
    } catch (err) {
      if (isDuplicateKey(err)) {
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
    await this.db.withTransaction(async (session) => {
      const flipped = await WalletTransactionModel.updateMany(
        { reference, status: 'PENDING' },
        { $set: { status: 'SUCCESS', metadata } },
      ).session(session);
      if (flipped.modifiedCount !== 1) return;

      const row = await WalletTransactionModel.findOne({ reference }).session(session);
      if (!row) return;
      const wallet = await WalletModel.findOne({ _id: row.walletId }).session(session);
      if (!wallet) return;

      await WalletModel.updateOne({ _id: wallet.id }, { $inc: { balance: row.amount } }).session(
        session,
      );
    });
  }

  private async markFundingFailed(
    reference: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await WalletTransactionModel.updateMany(
      { reference, status: 'PENDING' },
      { $set: { status: 'FAILED', metadata } },
    );
  }

  private async currentBalance(userId: string): Promise<number> {
    const wallet = await WalletModel.findOne({ userId }).select({ balance: 1 });
    return wallet?.balance ?? 0;
  }
}
