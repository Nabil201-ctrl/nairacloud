import { ConfigService } from '@nestjs/config';
import { MIN_WALLET_FUND_NGN } from '@nairacloud/common';
import { WalletService } from './wallet.service';
import type { PaystackClient } from './paystack.client';

function makePrismaMock() {
  const state = {
    wallets: new Map<string, { userId: string; balance: number }>(),
    txs: new Map<
      string,
      {
        id: string;
        reference: string;
        amount: number;
        type: 'CREDIT' | 'DEBIT';
        status: 'PENDING' | 'SUCCESS' | 'FAILED';
        userId: string;
        metadata?: unknown;
      }
    >,
  };

  const txClient = {
    wallet: {
      upsert: jest.fn(async ({ where, create }: any) => {
        if (!state.wallets.has(where.userId)) {
          state.wallets.set(where.userId, { userId: where.userId, balance: create?.balance ?? 0 });
        }
        return state.wallets.get(where.userId);
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const w = state.wallets.get(where.userId)!;
        if (data.balance?.increment != null) w.balance += data.balance.increment;
        if (data.balance?.decrement != null) w.balance -= data.balance.decrement;
        return w;
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        const w = state.wallets.get(where.userId);
        if (!w) return { count: 0 };
        const minBal = where.balance?.gte;
        if (minBal != null && w.balance < minBal) return { count: 0 };
        if (data.balance?.decrement != null) w.balance -= data.balance.decrement;
        if (data.balance?.increment != null) w.balance += data.balance.increment;
        return { count: 1 };
      }),
      findUnique: jest.fn(async ({ where }: any) => state.wallets.get(where.userId) ?? null),
    },
    walletTransaction: {
      findUnique: jest.fn(async ({ where }: any) => {
        const row = state.txs.get(where.reference);
        if (!row) return null;
        return { ...row, wallet: { userId: row.userId } };
      }),
      findUniqueOrThrow: jest.fn(async ({ where }: any) => {
        const row = state.txs.get(where.reference);
        if (!row) throw new Error('not found');
        return { ...row, wallet: { userId: row.userId } };
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        const row = state.txs.get(where.reference);
        if (!row || row.status !== where.status) return { count: 0 };
        row.status = data.status;
        if (data.metadata !== undefined) row.metadata = data.metadata;
        if (data.description !== undefined) (row as any).description = data.description;
        return { count: 1 };
      }),
      create: jest.fn(async ({ data }: any) => {
        const userId = data.wallet.connect.userId;
        const row = {
          id: `id_${data.reference}`,
          reference: data.reference,
          amount: data.amount,
          type: data.type,
          status: data.status,
          userId,
          metadata: data.metadata,
        };
        if (state.txs.has(data.reference)) {
          const err: any = new Error('Unique constraint');
          err.code = 'P2002';
          err.name = 'PrismaClientKnownRequestError';
          // Use a plain object that instanceof won't match; tests covering P2002
          // go through deductInTx with real Prisma error shape below when needed.
          throw Object.assign(err, { constructor: { name: 'PrismaClientKnownRequestError' } });
        }
        state.txs.set(data.reference, row);
        return row;
      }),
    },
  };

  const prisma = {
    ...txClient,
    user: {
      findUnique: jest.fn(async ({ where }: any) =>
        where.id === 'u1' ? { id: 'u1', email: 'u1@example.com' } : null,
      ),
    },
    walletTransaction: {
      ...txClient.walletTransaction,
      findFirst: jest.fn(async ({ where }: any) => {
        const row = state.txs.get(where.reference);
        if (!row) return null;
        if (where.wallet?.userId && row.userId !== where.wallet.userId) return null;
        return row;
      }),
      findUnique: txClient.walletTransaction.findUnique,
      update: jest.fn(async ({ where, data }: any) => {
        const row = state.txs.get(where.reference);
        if (!row) return null;
        Object.assign(row, data);
        return row;
      }),
      updateMany: txClient.walletTransaction.updateMany,
      create: txClient.walletTransaction.create,
    },
    wallet: {
      ...txClient.wallet,
      upsert: jest.fn(async (args: any) => {
        const userId = args.where.userId;
        if (!state.wallets.has(userId)) {
          state.wallets.set(userId, { userId, balance: args.create?.balance ?? 0 });
        }
        const w = state.wallets.get(userId)!;
        return {
          ...w,
          transactions: [...state.txs.values()]
            .filter((t) => t.userId === userId)
            .map((t) => ({ ...t, createdAt: new Date() })),
        };
      }),
    },
    $transaction: jest.fn(async (fn: (tx: typeof txClient) => Promise<unknown>) => fn(txClient)),
    __state: state,
    __tx: txClient,
  };

  return prisma;
}

describe('WalletService', () => {
  let prisma: ReturnType<typeof makePrismaMock>;
  let paystack: jest.Mocked<Pick<PaystackClient, 'initialize' | 'verify'>>;
  let service: WalletService;

  beforeEach(() => {
    prisma = makePrismaMock();
    paystack = {
      initialize: jest.fn(),
      verify: jest.fn(),
    };
    const config = {
      get: (k: string) => {
        if (k === 'FRONTEND_URL') return 'https://app.example.com';
        if (k === 'WALLET_REQUIRE_AMOUNT_MATCH') return true;
        return undefined;
      },
    } as unknown as ConfigService;

    service = new WalletService(prisma as any, paystack as any, config);
  });

  it(`rejects funding below ₦${MIN_WALLET_FUND_NGN}`, async () => {
    await expect(service.fundWallet('u1', MIN_WALLET_FUND_NGN - 1)).rejects.toMatchObject({
      code: 'INVALID_AMOUNT',
    });
  });

  it('deduct is atomic: insufficient balance returns false without writing a DEBIT', async () => {
    prisma.__state.wallets.set('u1', { userId: 'u1', balance: 500 });
    const ok = await service.deduct('u1', 1000, 'test');
    expect(ok).toBe(false);
    expect(prisma.__state.wallets.get('u1')!.balance).toBe(500);
    expect(prisma.__state.txs.size).toBe(0);
  });

  it('deduct succeeds when balance covers amount', async () => {
    prisma.__state.wallets.set('u1', { userId: 'u1', balance: 5000 });
    const ok = await service.deduct('u1', 1500, 'instance');
    expect(ok).toBe(true);
    expect(prisma.__state.wallets.get('u1')!.balance).toBe(3500);
    expect([...prisma.__state.txs.values()][0]).toMatchObject({
      type: 'DEBIT',
      status: 'SUCCESS',
      amount: 1500,
    });
  });

  it('deductInTx is idempotent for an existing SUCCESS debit reference', async () => {
    prisma.__state.wallets.set('u1', { userId: 'u1', balance: 2000 });
    prisma.__state.txs.set('wallet_debit_renew_sub_202609', {
      id: 't1',
      reference: 'wallet_debit_renew_sub_202609',
      amount: 1000,
      type: 'DEBIT',
      status: 'SUCCESS',
      userId: 'u1',
    });

    const ok = await service.deductInTx(prisma.__tx as any, {
      userId: 'u1',
      amountNgn: 1000,
      reference: 'wallet_debit_renew_sub_202609',
      description: 'renew',
    });
    expect(ok).toBe(true);
    expect(prisma.__state.wallets.get('u1')!.balance).toBe(2000);
    expect(prisma.__tx.wallet.updateMany).not.toHaveBeenCalled();
  });

  it('concurrent creditFromPending credits balance only once', async () => {
    prisma.__state.wallets.set('u1', { userId: 'u1', balance: 0 });
    prisma.__state.txs.set('wallet_fund_abc', {
      id: 't1',
      reference: 'wallet_fund_abc',
      amount: 2000,
      type: 'CREDIT',
      status: 'PENDING',
      userId: 'u1',
    });

    paystack.verify.mockResolvedValue({
      status: 'success',
      amount: 2000 * 100,
      currency: 'NGN',
      reference: 'wallet_fund_abc',
    });

    await Promise.all([
      service.processWalletWebhook('wallet_fund_abc'),
      service.processWalletWebhook('wallet_fund_abc'),
    ]);

    expect(prisma.__state.wallets.get('u1')!.balance).toBe(2000);
    expect(prisma.__state.txs.get('wallet_fund_abc')!.status).toBe('SUCCESS');
  });

  it('amount mismatch marks FAILED and does not credit', async () => {
    prisma.__state.wallets.set('u1', { userId: 'u1', balance: 0 });
    prisma.__state.txs.set('wallet_fund_mm', {
      id: 't1',
      reference: 'wallet_fund_mm',
      amount: 2000,
      type: 'CREDIT',
      status: 'PENDING',
      userId: 'u1',
    });

    paystack.verify.mockResolvedValue({
      status: 'success',
      amount: 100 * 100,
      currency: 'NGN',
      reference: 'wallet_fund_mm',
    });

    await service.processWalletWebhook('wallet_fund_mm');
    expect(prisma.__state.wallets.get('u1')!.balance).toBe(0);
    expect(prisma.__state.txs.get('wallet_fund_mm')!.status).toBe('FAILED');
    expect(prisma.__state.txs.get('wallet_fund_mm')!.metadata).toMatchObject({
      reason: 'amount_mismatch',
      expectedKobo: 200000,
      paidKobo: 10000,
    });
  });

  it('async pending verify leaves PENDING and returns PENDING', async () => {
    prisma.__state.wallets.set('u1', { userId: 'u1', balance: 0 });
    prisma.__state.txs.set('wallet_fund_p', {
      id: 't1',
      reference: 'wallet_fund_p',
      amount: 2000,
      type: 'CREDIT',
      status: 'PENDING',
      userId: 'u1',
    });

    paystack.verify.mockResolvedValue({
      status: 'ongoing',
      amount: 2000 * 100,
      reference: 'wallet_fund_p',
    });

    const result = await service.verifyFunding('u1', 'wallet_fund_p');
    expect(result.status).toBe('PENDING');
    expect(prisma.__state.txs.get('wallet_fund_p')!.status).toBe('PENDING');
  });

  it('terminal failed verify marks FAILED', async () => {
    prisma.__state.wallets.set('u1', { userId: 'u1', balance: 0 });
    prisma.__state.txs.set('wallet_fund_f', {
      id: 't1',
      reference: 'wallet_fund_f',
      amount: 2000,
      type: 'CREDIT',
      status: 'PENDING',
      userId: 'u1',
    });

    paystack.verify.mockResolvedValue({
      status: 'abandoned',
      amount: 2000 * 100,
      reference: 'wallet_fund_f',
    });

    await expect(service.verifyFunding('u1', 'wallet_fund_f')).rejects.toMatchObject({
      code: 'FUNDING_FAILED',
    });
    expect(prisma.__state.txs.get('wallet_fund_f')!.status).toBe('FAILED');
  });
});
