import { rateCardPrice } from './rate-card';

describe('rateCardPrice', () => {
  it('reads overrides from a plain object (lean query result)', () => {
    expect(rateCardPrice({ small: 1500 }, 'small')).toBe(1500);
  });

  it('reads overrides from a Map (hydrated document)', () => {
    expect(rateCardPrice(new Map([['small', 1500]]), 'small')).toBe(1500);
  });

  it('returns undefined when there is no override', () => {
    expect(rateCardPrice({ small: 1500 }, 'large')).toBeUndefined();
    expect(rateCardPrice(undefined, 'small')).toBeUndefined();
    expect(rateCardPrice(null, 'small')).toBeUndefined();
  });

  it('ignores inherited and non-numeric values', () => {
    expect(rateCardPrice({}, 'toString')).toBeUndefined();
    expect(rateCardPrice({ small: Number.NaN }, 'small')).toBeUndefined();
  });
});
