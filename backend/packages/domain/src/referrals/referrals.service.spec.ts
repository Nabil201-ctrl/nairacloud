import { REFERRAL_BONUS_NGN } from '@nairacloud/common';
import {
  ReferralHistoryModel,
  ReferralModel,
  ReferralStatus,
  UserModel,
} from '@nairacloud/mongoose';
import { ReferralService } from './referrals.service';
import type { WalletService } from '../billing/wallet.service';
import type { NotificationsService } from '../notifications/notifications.service';

type HistoryRow = {
  id: string;
  referralId: string;
  referredId: string;
  email: string;
  amount: number;
  status: string;
  paidAt?: Date | null;
};

/** Thenable query stub supporting the `.session()/.select()/.sort()/.limit()` chains. */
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

describe('ReferralService', () => {
  let referral: { id: string; userId: string; code: string; totalEarned: number };
  let history: HistoryRow[];
  let wallet: { creditToUser: jest.Mock };
  let notifications: { enqueueInApp: jest.Mock };
  let service: ReferralService;

  beforeEach(() => {
    referral = { id: 'ref_1', userId: 'referrer_1', code: 'abcd1234', totalEarned: 0 };
    history = [
      {
        id: 'hist_1',
        referralId: referral.id,
        referredId: 'buyer_1',
        email: 'buyer@example.com',
        amount: REFERRAL_BONUS_NGN,
        status: ReferralStatus.PENDING,
        paidAt: null,
      },
    ];
    wallet = { creditToUser: jest.fn().mockResolvedValue(undefined) };
    notifications = { enqueueInApp: jest.fn().mockResolvedValue(undefined) };
    service = new ReferralService(
      wallet as unknown as WalletService,
      notifications as unknown as NotificationsService,
    );

    jest.spyOn(ReferralHistoryModel, 'findOneAndUpdate').mockImplementation(((
      filter: any,
      update: any,
    ) => {
      const row = history.find(
        (h) => h.referredId === filter?.referredId && h.status === filter?.status,
      );
      if (!row) return query(null);
      Object.assign(row, update?.$set ?? {});
      return query({ ...row });
    }) as any);

    jest.spyOn(ReferralHistoryModel, 'updateOne').mockImplementation(((filter: any, update: any) => {
      const row = history.find((h) => h.id === filter?._id && h.status === filter?.status);
      if (row) Object.assign(row, update?.$set ?? {});
      return query({ modifiedCount: row ? 1 : 0 });
    }) as any);

    jest.spyOn(ReferralHistoryModel, 'create').mockImplementation(((doc: any) =>
      query({ ...doc, id: 'hist_new' })) as any);

    jest.spyOn(ReferralModel, 'findOne').mockImplementation(((filter: any) =>
      filter?.userId === referral.userId ||
      filter?._id === referral.id ||
      filter?.code === referral.code
        ? query({ ...referral })
        : query(null)) as any);

    jest.spyOn(ReferralModel, 'updateOne').mockImplementation(((filter: any, update: any) => {
      if (filter?._id === referral.id) referral.totalEarned += update?.$inc?.totalEarned ?? 0;
      return query({ modifiedCount: 1 });
    }) as any);

    jest.spyOn(UserModel, 'findOne').mockImplementation(((filter: any) =>
      query(
        filter?._id === 'buyer_1' || filter?._id === referral.userId
          ? { id: filter._id, email: 'buyer@example.com', name: 'Buyer' }
          : null,
      )) as any);

    jest.spyOn(UserModel, 'updateOne').mockImplementation((() => query({ modifiedCount: 1 })) as any);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('records the referral at signup without paying anything', async () => {
    await service.processReferralSignup('buyer_1', 'abcd1234');

    expect(wallet.creditToUser).not.toHaveBeenCalled();
    expect(history[0]?.status).toBe(ReferralStatus.PENDING);
    expect(referral.totalEarned).toBe(0);
    expect(notifications.enqueueInApp).toHaveBeenCalledWith(
      referral.userId,
      'referral.signup',
      expect.any(String),
      expect.stringContaining('once they deploy their first paid instance'),
      { referralCode: 'abcd1234' },
    );
  });

  it('pays the referrer once after the referred customer purchases', async () => {
    await service.rewardOnFirstPurchase('buyer_1');

    expect(wallet.creditToUser).toHaveBeenCalledTimes(1);
    expect(wallet.creditToUser).toHaveBeenCalledWith(
      referral.userId,
      REFERRAL_BONUS_NGN,
      'referral_credit_hist_1',
      expect.stringContaining('bu***@example.com'),
    );
    expect(history[0]?.status).toBe(ReferralStatus.PAID_OUT);
    expect(history[0]?.paidAt).toBeInstanceOf(Date);
    expect(referral.totalEarned).toBe(REFERRAL_BONUS_NGN);
    expect(notifications.enqueueInApp).toHaveBeenCalledWith(
      referral.userId,
      'referral.reward',
      expect.stringContaining('credited'),
      expect.any(String),
      { referralCode: referral.code },
    );
  });

  it('never pays twice for the same referred customer', async () => {
    await service.rewardOnFirstPurchase('buyer_1');
    await service.rewardOnFirstPurchase('buyer_1');

    expect(wallet.creditToUser).toHaveBeenCalledTimes(1);
    expect(referral.totalEarned).toBe(REFERRAL_BONUS_NGN);
  });

  it('releases the claim so a later purchase retries when crediting fails', async () => {
    wallet.creditToUser.mockRejectedValueOnce(new Error('wallet down'));

    await service.rewardOnFirstPurchase('buyer_1');

    expect(history[0]?.status).toBe(ReferralStatus.PENDING);
    expect(history[0]?.paidAt).toBeNull();
    expect(referral.totalEarned).toBe(0);

    await service.rewardOnFirstPurchase('buyer_1');

    expect(wallet.creditToUser).toHaveBeenCalledTimes(2);
    expect(history[0]?.status).toBe(ReferralStatus.PAID_OUT);
    expect(referral.totalEarned).toBe(REFERRAL_BONUS_NGN);
  });

  it('does nothing for a customer who was not referred', async () => {
    await service.rewardOnFirstPurchase('stranger_1');

    expect(wallet.creditToUser).not.toHaveBeenCalled();
    expect(notifications.enqueueInApp).not.toHaveBeenCalled();
  });

  it('reports the configured reward so the dashboard copy cannot drift', async () => {
    jest.spyOn(UserModel, 'countDocuments').mockImplementation((() => query(0)) as any);
    jest.spyOn(ReferralHistoryModel, 'countDocuments').mockImplementation((() => query(0)) as any);
    jest.spyOn(ReferralHistoryModel, 'find').mockImplementation((() => query([])) as any);

    const payload = await service.getReferralStats(referral.userId);

    expect(payload.bonusNgn).toBe(REFERRAL_BONUS_NGN);
    expect(payload.referralCode).toBe(referral.code);
  });

  it('never throws out to the buyer when the referral side fails', async () => {
    jest
      .spyOn(ReferralHistoryModel, 'findOneAndUpdate')
      .mockRejectedValueOnce(new Error('mongo blip'));

    await expect(service.rewardOnFirstPurchase('buyer_1')).resolves.toBeUndefined();
    expect(wallet.creditToUser).not.toHaveBeenCalled();
    expect(history[0]?.status).toBe(ReferralStatus.PENDING);
  });
});
