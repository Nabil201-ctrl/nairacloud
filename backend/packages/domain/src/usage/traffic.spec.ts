import { trafficGbFromCumulativeMb } from './traffic';

describe('trafficGbFromCumulativeMb', () => {
  it('returns 0 for empty samples', () => {
    expect(trafficGbFromCumulativeMb([])).toBe(0);
  });

  it('sums positive deltas across the window', () => {
    // 100 MB → 356 MB = 256 MB = 0.25 GB
    expect(
      trafficGbFromCumulativeMb([{ networkMb: 100 }, { networkMb: 228 }, { networkMb: 356 }]),
    ).toBe(0.25);
  });

  it('handles counter resets after container restart', () => {
    // 50→200 (+150), reset to 10 (+10), then 10→74 (+64) => 224 MB ≈ 0.22 GB
    expect(
      trafficGbFromCumulativeMb([
        { networkMb: 50 },
        { networkMb: 200 },
        { networkMb: 10 },
        { networkMb: 74 },
      ]),
    ).toBe(0.22);
  });
});
