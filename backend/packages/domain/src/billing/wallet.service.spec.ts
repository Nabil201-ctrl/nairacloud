import { ConfigService } from '@nestjs/config';
import { MIN_WALLET_FUND_NGN } from '@nairacloud/common';
import { UserModel, WalletModel, WalletTransactionModel } from '@nairacloud/mongoose';
import { MongooseService } from '@nairacloud/mongoose';
import { WalletService } from './wallet.service';
import type { PaystackClient } from './paystack.client';

type Row = {
  id: string;
  walletId: string;
  userId?: string;
  reference: string;
  amount: number;
  type: 'CREDIT' | 'DEBIT';
  status: 'PENDING' | 'SUCCESS' | 'FAILED';
  description?: string;
  metadata?: unknown;
};

type Wallet = { id: string; userId: string; balance: number };

/** Thenable query stub that supports `.session()` / `.select()` chaining. */
function query<T>(val: T): any {
  const p = Promise.resolve(val);
  const obj: any = p;
  obj.session = () => obj;
  obj.select = () => obj;
  obj.sort = () => obj;
  obj.skip = () => obj;
  obj.limit = () => obj;
  return obj;
}

describe('WalletService', () => {
  let state: { wallets: Wallet[]; txs: Map<string, Row>; seq: number };
  let paystack: jest.Mocked<Pick<PaystackClient, 'initialize' | 'verify'>>;
  let service: WalletService;

  const resetModelSpies = () => {
    jest.restoreAllMocks();
  };

  beforeEach(() => {
    state = {
      wallets: [],
      txs: new Map(),
      seq: 0,
    };

    const walletById = (id: string) => state.wallets.find((w) => w.id === id);
    const walletByUser = (userId: string) => state.wallets.find((w) => w.userId === userId);

    jest.spyOn(WalletModel, 'findOneAndUpdate').mockImplementation((filter: any) => {
      const userId = filter?.userId;
      let wallet = walletByUser(userId);
      if (!wallet) {
        wallet = { id: `w_${++state.seq}`, userId, balance: 0 };
        state.wallets.push(wallet);
      }
      return query(wallet);
    });

    jest.spyOn(WalletModel, 'findOne').mockImplementation((filter: any) => {
      let wallet: Wallet | null = null;
      if (filter?._id) wallet = walletById(filter._id) ?? null;
      if (filter?.userId) wallet = walletByUser(filter.userId) ?? null;
      return query(wallet);
    });

    jest.spyOn(WalletModel, 'updateOne').mockImplementation(((filter: any, update: any) => {
      const wallet = filter?.userId
        ? walletByUser(filter.userId)
        : filter?._id
          ? walletById(filter._id)
          : null;
      if (!wallet) return query({ matchedCount: 0, modifiedCount: 0 });
      const minBal = filter?.balance?.$gte;
      if (minBal != null && wallet.balance < minBal) {
        return query({ matchedCount: 0, modifiedCount: 0 });
      }
      const inc = update?.$inc?.balance;
      if (inc != null) wallet.balance += inc;
      return query({ matchedCount: 1, modifiedCount: inc === 0 ? 0 : 1 });
    }) as any);

    jest.spyOn(WalletTransactionModel, 'findOne').mockImplementation((filter: any) => {
      const row = state.txs.get(filter?.reference) ?? null;
      return query(row);
    });

    jest
      .spyOn(WalletTransactionModel, 'updateMany')
      .mockImplementation((filter: any, update: any) => {
        const row = state.txs.get(filter?.reference);
        if (!row || row.status !== filter?.status) {
          return query({ matchedCount: 0, modifiedCount: 0 });
        }
        row.status = update?.$set?.status;
        if (update?.$set?.metadata !== undefined) row.metadata = update.$set.metadata;
        if (update?.$set?.description !== undefined) row.description = update.$set.description;
        return query({ matchedCount: 1, modifiedCount: 1 });
      });

    jest.spyOn(WalletTransactionModel, 'create').mockImplementation((async (docs: any) => {
      const list = Array.isArray(docs) ? docs : [docs];
      return list.map((d) => {
        if (state.txs.has(d.reference)) {
          const err: any = new Error('Duplicate key');
          err.code = 11000;
          throw err;
        }
        const row: Row = {
          id: `tx_${++state.seq}`,
          walletId: d.walletId,
          userId: d.userId,
          reference: d.reference,
          amount: d.amount,
          type: d.type,
          status: d.status,
          description: d.description,
          metadata: d.metadata,
        };
        state.txs.set(d.reference, row);
        return row;
      });
    }) as any);

    jest
      .spyOn(UserModel, 'findOne')
      .mockImplementation((filter: any) =>
        query(filter?._id === 'u1' ? { id: 'u1', email: 'u1@example.com' } : null),
      );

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

    const db = {
      withTransaction: jest.fn((run: (s: any) => Promise<unknown>) => run({})) as never,
    } as unknown as MongooseService;
    service = new WalletService(db, paystack as any, config);
  });

  afterEach(() => resetModelSpies());

  it(`rejects funding below ₦${MIN_WALLET_FUND_NGN}`, async () => {
    await expect(service.fundWallet('u1', MIN_WALLET_FUND_NGN - 1)).rejects.toMatchObject({
      code: 'INVALID_AMOUNT',
    });
  });

  it('deduct is atomic: insufficient balance returns false without writing a DEBIT', async () => {
    state.wallets.push({ id: 'w1', userId: 'u1', balance: 500 });
    const ok = await service.deduct('u1', 1000, 'test');
    expect(ok).toBe(false);
    expect(state.wallets.find((w) => w.userId === 'u1')!.balance).toBe(500);
    expect(state.txs.size).toBe(0);
  });

  it('deduct succeeds when balance covers amount', async () => {
    state.wallets.push({ id: 'w1', userId: 'u1', balance: 5000 });
    const ok = await service.deduct('u1', 1500, 'instance');
    expect(ok).toBe(true);
    expect(state.wallets.find((w) => w.userId === 'u1')!.balance).toBe(3500);
    expect([...state.txs.values()][0]).toMatchObject({
      type: 'DEBIT',
      status: 'SUCCESS',
      amount: 1500,
    });
  });

  it('deductInTx is idempotent for an existing SUCCESS debit reference', async () => {
    state.wallets.push({ id: 'w1', userId: 'u1', balance: 2000 });
    const wallet = state.wallets[0];
    state.txs.set('wallet_debit_renew_sub_202609', {
      id: 't1',
      walletId: wallet.id,
      reference: 'wallet_debit_renew_sub_202609',
      amount: 1000,
      type: 'DEBIT',
      status: 'SUCCESS',
      userId: 'u1',
    });

    const updateOne = jest.spyOn(WalletModel, 'updateOne');
    const ok = await service.deductInTx({} as never, {
      userId: 'u1',
      amountNgn: 1000,
      reference: 'wallet_debit_renew_sub_202609',
      description: 'renew',
    });
    expect(ok).toBe(true);
    expect(state.wallets.find((w) => w.userId === 'u1')!.balance).toBe(2000);
    expect(updateOne).not.toHaveBeenCalled();
  });

  it('concurrent creditFromPending credits balance only once', async () => {
    state.wallets.push({ id: 'w1', userId: 'u1', balance: 0 });
    const wallet = state.wallets[0];
    state.txs.set('wallet_fund_abc', {
      id: 't1',
      walletId: wallet.id,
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
    } as any);

    await Promise.all([
      service.processWalletWebhook('wallet_fund_abc'),
      service.processWalletWebhook('wallet_fund_abc'),
    ]);

    expect(state.wallets.find((w) => w.userId === 'u1')!.balance).toBe(2000);
    expect(state.txs.get('wallet_fund_abc')!.status).toBe('SUCCESS');
  });

  it('amount mismatch marks FAILED and does not credit', async () => {
    state.wallets.push({ id: 'w1', userId: 'u1', balance: 0 });
    const wallet = state.wallets[0];
    state.txs.set('wallet_fund_mm', {
      id: 't1',
      walletId: wallet.id,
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
    } as any);

    await service.processWalletWebhook('wallet_fund_mm');
    expect(state.wallets.find((w) => w.userId === 'u1')!.balance).toBe(0);
    expect(state.txs.get('wallet_fund_mm')!.status).toBe('FAILED');
    expect(state.txs.get('wallet_fund_mm')!.metadata).toMatchObject({
      reason: 'amount_mismatch',
      expectedKobo: 200000,
      paidKobo: 10000,
    });
  });

  it('async pending verify leaves PENDING and returns PENDING', async () => {
    state.wallets.push({ id: 'w1', userId: 'u1', balance: 0 });
    const wallet = state.wallets[0];
    state.txs.set('wallet_fund_p', {
      id: 't1',
      walletId: wallet.id,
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
    } as any);

    const result = await service.verifyFunding('u1', 'wallet_fund_p');
    expect(result.status).toBe('PENDING');
    expect(state.txs.get('wallet_fund_p')!.status).toBe('PENDING');
  });

  it('terminal failed verify marks FAILED', async () => {
    state.wallets.push({ id: 'w1', userId: 'u1', balance: 0 });
    const wallet = state.wallets[0];
    state.txs.set('wallet_fund_f', {
      id: 't1',
      walletId: wallet.id,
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
    } as any);

    await expect(service.verifyFunding('u1', 'wallet_fund_f')).rejects.toMatchObject({
      code: 'FUNDING_FAILED',
    });
    expect(state.txs.get('wallet_fund_f')!.status).toBe('FAILED');
  });
});
