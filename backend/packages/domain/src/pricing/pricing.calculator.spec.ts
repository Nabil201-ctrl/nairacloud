import { normalizePlanPricing, quotePlan, recommendPlan, roundMoney } from './pricing.calculator';
import type { PlanPricingConfig } from './pricing.types';

const starter: PlanPricingConfig = {
  id: 'p-starter',
  name: 'Starter',
  slug: 'starter',
  status: 'ACTIVE',
  cpu: 1,
  ramMb: 1024,
  storageGb: 25,
  priceNgn: 3500,
  includedActiveUsers: 25,
  perActiveUserNgn: 50,
  includedTrafficGb: 100,
  perTrafficGbNgn: 20,
  perExtraCpuNgn: 1000,
  perExtraRamGbNgn: 500,
  perExtraStorageGbNgn: 50,
};

const pro: PlanPricingConfig = {
  id: 'p-pro',
  name: 'Pro',
  slug: 'pro',
  status: 'ACTIVE',
  cpu: 4,
  ramMb: 4096,
  storageGb: 100,
  priceNgn: 14000,
  includedActiveUsers: 200,
  perActiveUserNgn: 40,
  includedTrafficGb: 500,
  perTrafficGbNgn: 15,
  perExtraCpuNgn: 1000,
  perExtraRamGbNgn: 500,
  perExtraStorageGbNgn: 50,
};

describe('pricing calculator', () => {
  it('charges only the base price inside the allowances', () => {
    const quote = quotePlan(starter, {
      activeUsers: 10,
      trafficGb: 10,
      cpu: 1,
      ramGb: 1,
      storageGb: 25,
    });

    expect(quote.totalNgn).toBe(3500);
    expect(quote.lines).toHaveLength(1);
    expect(quote.lines[0]).toMatchObject({ code: 'base', amountNgn: 3500 });
    expect(quote.overage).toEqual({
      activeUsers: 0,
      trafficGb: 0,
      cpu: 0,
      ramGb: 0,
      storageGb: 0,
    });
    expect(quote.fits.provisionable).toBe(true);
    expect(quote.effectivePerUserNgn).toBe(350);
  });

  it('prices users, traffic, and resource overage as separate lines', () => {
    const quote = quotePlan(starter, {
      activeUsers: 30,
      trafficGb: 120,
      cpu: 1.5,
      ramGb: 1.5,
      storageGb: 30,
    });

    expect(quote.lines.map((line) => line.code)).toEqual([
      'base',
      'users',
      'traffic',
      'cpu',
      'ram',
      'storage',
    ]);
    expect(quote.overage).toEqual({
      activeUsers: 5,
      trafficGb: 20,
      cpu: 0.5,
      ramGb: 0.5,
      storageGb: 5,
    });
    // 3500 base + 250 users + 400 traffic + 500 cpu + 250 ram + 250 storage
    expect(quote.totalNgn).toBe(5150);
    expect(quote.warnings).toEqual(
      expect.arrayContaining([
        expect.stringContaining('additional active users'),
        expect.stringContaining('over the traffic allowance'),
        expect.stringContaining('hard resource cap still applies'),
      ]),
    );
  });

  it('treats missing metering fields as "not metered" for legacy plans', () => {
    const legacy = normalizePlanPricing({
      id: 'p-legacy',
      name: 'Legacy',
      status: 'ACTIVE',
      cpu: 1,
      ramMb: 1024,
      storageGb: 25,
      priceNgn: 7000,
    });

    expect(legacy.includedActiveUsers).toBe(0);
    expect(legacy.perTrafficGbNgn).toBe(0);

    const quote = quotePlan(legacy, {
      activeUsers: 1000,
      trafficGb: 1000,
      cpu: 99,
    });
    expect(quote.totalNgn).toBe(7000);
    expect(quote.lines).toHaveLength(1);
    expect(quote.fits.provisionable).toBe(false);
    expect(quote.warnings).toEqual(
      expect.arrayContaining([
        expect.stringContaining('no per-user rate'),
        expect.stringContaining('unmetered'),
        expect.stringContaining('no overage rate is configured'),
      ]),
    );
  });

  it('recommends the cheapest plan that provisions the workload', () => {
    const result = recommendPlan([starter, pro], {
      activeUsers: 25,
      trafficGb: 100,
      cpu: 1,
      ramGb: 0.5,
      storageGb: 25,
    });

    expect(result.quote.plan.id).toBe('p-starter');
    expect(result.quote.recommended).toBe(true);
    expect(result.quote.totalNgn).toBe(3500);
    expect(result.quote.alternatives[0]).toMatchObject({ planId: 'p-pro', totalNgn: 14000 });
  });

  it('moves up a tier when the requested compute no longer fits', () => {
    const result = recommendPlan([starter, pro], {
      activeUsers: 150,
      trafficGb: 400,
      cpu: 3,
      ramGb: 3,
      storageGb: 60,
    });

    expect(result.quote.plan.id).toBe('p-pro');
    expect(result.quote.totalNgn).toBe(14000);
    expect(result.quote.fits.provisionable).toBe(true);
  });

  it('falls back to a metered quote with a warning when no plan fits', () => {
    const result = recommendPlan([starter, pro], {
      activeUsers: 500,
      trafficGb: 0,
      cpu: 8,
      ramGb: 8,
      storageGb: 200,
    });

    expect(result.quote.plan.id).toBe('p-pro');
    expect(result.quote.fits.provisionable).toBe(false);
    expect(result.quote.warnings).toEqual(
      expect.arrayContaining([expect.stringContaining('No plan covers the requested')]),
    );
    expect(result.quote.totalNgn).toBe(37000);
  });

  it('keeps kobo precision when a rate has decimals', () => {
    const quote = quotePlan(
      {
        ...starter,
        priceNgn: 1000,
        includedActiveUsers: 0,
        perActiveUserNgn: 12.345,
      },
      { activeUsers: 3 },
    );

    expect(quote.lines[1].amountNgn).toBe(37.04);
    expect(quote.totalNgn).toBe(1037.04);
    expect(roundMoney(1037.035)).toBe(1037.04);
  });
});
