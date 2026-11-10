import { ConfigService } from '@nestjs/config';
import {
  InstanceModel,
  PlanModel,
  UsageMetricModel,
} from '@nairacloud/mongoose';
import { UsageService } from './usage.service';

const NOW = new Date('2026-04-01T00:00:00Z');
const DAY = 24 * 3600 * 1000;

function endOfWindow() {
  const end = new Date(NOW);
  end.setUTCHours(0, 0, 0, 0);
  end.setUTCDate(end.getUTCDate() + 1);
  return end;
}

function startOfWindow() {
  const start = new Date(endOfWindow());
  start.setUTCDate(start.getUTCDate() - 30);
  return start;
}

const START = startOfWindow();

function dayDate(offset: number): Date {
  const d = new Date(START);
  d.setUTCDate(START.getUTCDate() + offset);
  return d;
}

function instance(
  id: string,
  overrides: Partial<{
    planId: string;
    createdAt: Date | null;
    deletedAt: Date | null;
    allocatedCpu: number | null;
  }> = {},
) {
  return {
    id,
    planId: overrides.planId ?? 'p1',
    createdAt: overrides.createdAt ?? null,
    deletedAt: overrides.deletedAt ?? null,
    allocatedCpu: overrides.allocatedCpu ?? null,
    payAsYouGoEnabled: true,
    updatedAt: NOW,
  } as any;
}

function plan(id: string, priceNgn: number, cpu = 1, ramMb = 1024, storageGb = 20) {
  return { id, name: `Plan ${id}`, cpu, ramMb, storageGb, priceNgn, updatedAt: NOW } as any;
}

function sample(instanceId: string, dayOffset: number, cpuPct = 0, ramMb = 0, networkMb = 0) {
  return {
    instanceId,
    timestamp: dayDate(dayOffset),
    cpuPct,
    ramMb,
    networkMb,
    updatedAt: NOW,
  } as any;
}

function makeSvc(configOverrides: Record<string, unknown> = {}) {
  const defaults: Record<string, unknown> = {
    USAGE_RATE_CPU_NGN: 700,
    USAGE_RATE_RAM_GB_NGN: 700,
    USAGE_RATE_EGRESS_GB_NGN: 400,
    USAGE_INCLUDED_EGRESS_GB: 2,
  };
  const config = {
    get: (key: string) => (key in configOverrides ? configOverrides[key] : defaults[key]),
  } as unknown as ConfigService;
  const notifications = { usageThresholdExceeded: jest.fn() };
  const redis = { get: jest.fn(), set: jest.fn() } as any;
  const instances = { fleetHealth: jest.fn() } as any;
  return new UsageService(notifications as any, config, redis as any, instances as any);
}

describe('paygCostSeries', () => {
  let metricSpy: any;
  let instanceFind: any;
  let planFind: any;
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(NOW);
    instanceFind = jest.spyOn(InstanceModel, 'find');
    planFind = jest.spyOn(PlanModel, 'find');
    const metricFind = jest.fn().mockImplementation(() => ({
      select: () => ({
        sort: () => ({
          lean: jest.fn().mockResolvedValue([]),
        }),
      }),
    }));
    metricSpy = jest.spyOn(UsageMetricModel, 'find').mockImplementation(metricFind);
    metricSpy.withResults = (results: any[]) => {
      metricFind.mockImplementation(() => ({
        select: () => ({
          sort: () => ({
            lean: jest.fn().mockResolvedValue(results),
          }),
        }),
      }));
    };
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('prorates the monthly plan base across each day of the window', async () => {
    const svc = makeSvc();
    instanceFind.mockResolvedValue([instance('i1', { createdAt: null, deletedAt: null })]);
    planFind.mockResolvedValue([plan('p1', 3000)]);

    const result = await svc.paygCostSeries('u1', 30);
    expect(result.enabled).toBe(true);
    expect(result.points).toHaveLength(30);
    // Every alive day charges one thirtieth of the monthly base.
    for (const point of result.points) {
      expect(point.baseNgn).toBeCloseTo(3000 / 30, 2);
      expect(point.overageNgn).toBe(0);
    }
    // Sum of the daily base equals the full monthly price.
    expect(
      result.points.reduce((s, p) => s + p.baseNgn, 0),
    ).toBeCloseTo(3000, 2);
    expect(result.points.reduce((s, p) => s + p.totalNgn, 0)).toBeCloseTo(3000, 2);
  });

  it('does not charge an instance before its creation date', async () => {
    const svc = makeSvc();
    // Created on day 10 of the 30-day window.
    const created = dayDate(10);
    instanceFind.mockResolvedValue([
      instance('i1', { createdAt: created, deletedAt: null }),
    ]);
    planFind.mockResolvedValue([plan('p1', 3000)]);

    const result = await svc.paygCostSeries('u1', 30);
    for (let offset = 0; offset < 30; offset++) {
      const point = result.points[offset];
      const day = dayDate(offset).toISOString().slice(0, 10);
      expect(point.date).toBe(day);
      if (offset < 10) {
        // Not alive yet: no base, no overage, no misleading cost.
        expect(point.baseNgn).toBe(0);
        expect(point.totalNgn).toBe(0);
      } else {
        expect(point.baseNgn).toBeCloseTo(3000 / 30, 2);
      }
    }
    // 20 alive days × price/30.
    expect(result.points.reduce((s, p) => s + p.baseNgn, 0)).toBeCloseTo((3000 / 30) * 20, 2);
  });

  it('stops charging an instance after its deletion date', async () => {
    const svc = makeSvc();
    // Deleted at the start of day 20; alive days 0..19.
    const deleted = dayDate(20);
    instanceFind.mockResolvedValue([
      instance('i1', { createdAt: null, deletedAt: deleted }),
    ]);
    planFind.mockResolvedValue([plan('p1', 3000)]);

    const result = await svc.paygCostSeries('u1', 30);
    for (let offset = 0; offset < 30; offset++) {
      const point = result.points[offset];
      if (offset < 20) {
        expect(point.baseNgn).toBeCloseTo(3000 / 30, 2);
      } else {
        // After deletion: no misleading historical cost.
        expect(point.baseNgn).toBe(0);
        expect(point.totalNgn).toBe(0);
      }
    }
    expect(result.points.reduce((s, p) => s + p.baseNgn, 0)).toBeCloseTo((3000 / 30) * 20, 2);
  });

  it('matches daily egress accumulation to the renewal formula', async () => {
    const svc = makeSvc({ USAGE_INCLUDED_EGRESS_GB: 2 });
    // Alive the whole window. 5 GB on day 0, 5 GB on day 1 → 10 GB total.
    instanceFind.mockResolvedValue([
      instance('i1', { createdAt: null, deletedAt: null }),
    ]);
    planFind.mockResolvedValue([plan('p1', 3000)]);
    metricSpy.withResults([
      // Cumulative counters: delta within each day = 5 GB.
      sample('i1', 0, 0, 0, 0),
      sample('i1', 0, 0, 0, 5 * 1024),
      sample('i1', 1, 0, 0, 5 * 1024),
      sample('i1', 1, 0, 0, 10 * 1024),
    ]);

    const result = await svc.paygCostSeries('u1', 30);
    // Renewal formula: max(0, 10 GB total - 2 GB included) = 8 GB at NGN 400/GB.
    const renewalOverageNgn = 8 * 400;
    const dailyEgress = result.points.reduce((s, p) => s + p.overageNgn, 0);
    expect(dailyEgress).toBeCloseTo(renewalOverageNgn, 2);
    // Day 0 and day 1 each carry half of the 8 GB overage.
    expect(result.points[0].overageNgn).toBeCloseTo(1600, 2);
    expect(result.points[1].overageNgn).toBeCloseTo(1600, 2);
    expect(result.points[2].overageNgn).toBe(0);
  });

  it('charges nothing for an instance with no paid plan', async () => {
    const svc = makeSvc();
    instanceFind.mockResolvedValue([
      instance('i1', { createdAt: null, deletedAt: null }),
    ]);
    planFind.mockResolvedValue([plan('p1', 0)]);

    const result = await svc.paygCostSeries('u1', 30);
    expect(result.points.every((p) => p.totalNgn === 0 && p.baseNgn === 0)).toBe(true);
  });

  it('excludes instances that were never alive in the window', async () => {
    const svc = makeSvc();
    // Created after the window ends.
    const created = new Date(endOfWindow());
    created.setUTCDate(created.getUTCDate() + 5);
    instanceFind.mockResolvedValue([
      instance('i1', { createdAt: created, deletedAt: null }),
    ]);
    planFind.mockResolvedValue([plan('p1', 3000)]);

    const result = await svc.paygCostSeries('u1', 30);
    expect(result.points.every((p) => p.totalNgn === 0)).toBe(true);
  });
});
