import { billableResources, peaksFromSamples } from './resources';

describe('resource peaks', () => {
  it('derives peak vCPU from cpuPct of allocated cores', () => {
    const peaks = peaksFromSamples(
      [
        { cpuPct: 40, ramMb: 512, diskGb: 8 },
        { cpuPct: 90, ramMb: 900, diskGb: 12 },
        { cpuPct: 55, ramMb: 700, diskGb: 10 },
      ],
      1,
    );
    expect(peaks.cpu).toBe(0.9);
    expect(peaks.ramGb).toBe(0.88);
    expect(peaks.storageGb).toBe(12);
    expect(peaks.samples).toBe(3);
  });

  it('ranks billable size up from plan when peak or allocation is higher', () => {
    const billable = billableResources({
      planCpu: 1,
      planRamGb: 1,
      planStorageGb: 20,
      peak: { cpu: 0.7, ramGb: 0.9, storageGb: 15, samples: 10 },
      allocatedCpu: 2,
      allocatedRamMb: 2048,
      allocatedStorageGb: 40,
    });
    expect(billable).toEqual({ cpu: 2, ramGb: 2, storageGb: 40 });
  });

  it('keeps plan floor when usage is idle', () => {
    const billable = billableResources({
      planCpu: 1,
      planRamGb: 1,
      planStorageGb: 20,
      peak: { cpu: 0.1, ramGb: 0.2, storageGb: 4, samples: 10 },
    });
    expect(billable).toEqual({ cpu: 1, ramGb: 1, storageGb: 20 });
  });

  it('PAYG peakOnly ignores allocated headroom for billing', () => {
    const billable = billableResources({
      planCpu: 1,
      planRamGb: 1,
      planStorageGb: 20,
      peak: { cpu: 1.4, ramGb: 1.2, storageGb: 10, samples: 10 },
      allocatedCpu: 4,
      allocatedRamMb: 8192,
      allocatedStorageGb: 100,
      peakOnly: true,
    });
    expect(billable).toEqual({ cpu: 1.4, ramGb: 1.2, storageGb: 20 });
  });
});
