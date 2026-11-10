import { ConfigService } from '@nestjs/config';
import { AUTO_BACKUP_PRICE_NGN } from '@nairacloud/common';
import { InstanceModel, PlanModel, UsageMetricModel } from '@nairacloud/mongoose';
import { UsageService } from './usage.service';

describe('auto-backup renewal line', () => {
  function makeSvc() {
    const config = {
      get: () => undefined,
    } as unknown as ConfigService;
    return new UsageService(
      { usageThresholdExceeded: jest.fn() } as any,
      config,
      { get: jest.fn(), set: jest.fn() } as any,
      { fleetHealth: jest.fn() } as any,
    );
  }

  beforeEach(() => {
    jest.restoreAllMocks();
    const chain: any = {
      select: jest.fn(),
      sort: jest.fn(),
      lean: jest.fn().mockResolvedValue([]),
    };
    chain.select.mockReturnValue(chain);
    chain.sort.mockReturnValue(chain);
    jest.spyOn(UsageMetricModel, 'find').mockReturnValue(chain);
  });

  it('adds ₦1500 weekly auto-backup line when enabled', async () => {
    jest.spyOn(PlanModel, 'findOne').mockResolvedValue({
      id: 'p1',
      name: 'Starter',
      slug: 'starter',
      status: 'ACTIVE',
      cpu: 1,
      ramMb: 1024,
      storageGb: 20,
      priceNgn: 3500,
      toJSON() {
        return this;
      },
    } as any);
    jest.spyOn(InstanceModel, 'findOne').mockResolvedValue({
      id: 'i1',
      planId: 'p1',
      deletedAt: null,
      payAsYouGoEnabled: false,
      autoBackupEnabled: true,
    } as any);

    const quoted = await makeSvc().quoteSubscriptionRenewal({
      id: 's1',
      instanceId: 'i1',
      planId: 'p1',
      nextBillingDate: new Date('2026-05-01T00:00:00Z'),
    });

    expect(quoted).not.toBeNull();
    const line = quoted!.quote.lines.find((l) => l.code === 'auto_backup');
    expect(line).toMatchObject({
      code: 'auto_backup',
      amountNgn: AUTO_BACKUP_PRICE_NGN,
      unitPriceNgn: AUTO_BACKUP_PRICE_NGN,
    });
    expect(quoted!.quote.totalNgn).toBe(3500 + AUTO_BACKUP_PRICE_NGN);
  });

  it('omits auto-backup line when disabled', async () => {
    jest.spyOn(PlanModel, 'findOne').mockResolvedValue({
      id: 'p1',
      name: 'Starter',
      slug: 'starter',
      status: 'ACTIVE',
      cpu: 1,
      ramMb: 1024,
      storageGb: 20,
      priceNgn: 3500,
      toJSON() {
        return this;
      },
    } as any);
    jest.spyOn(InstanceModel, 'findOne').mockResolvedValue({
      id: 'i1',
      planId: 'p1',
      deletedAt: null,
      payAsYouGoEnabled: false,
      autoBackupEnabled: false,
    } as any);

    const quoted = await makeSvc().quoteSubscriptionRenewal({
      id: 's1',
      instanceId: 'i1',
      planId: 'p1',
      nextBillingDate: new Date('2026-05-01T00:00:00Z'),
    });

    expect(quoted!.quote.lines.some((l) => l.code === 'auto_backup')).toBe(false);
    expect(quoted!.quote.totalNgn).toBe(3500);
  });
});
