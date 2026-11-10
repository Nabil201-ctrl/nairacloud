import { isManualAllocation, planAllocationMode } from './allocation-mode';

describe('planAllocationMode', () => {
  it('uses explicit mode when set', () => {
    expect(planAllocationMode({ allocationMode: 'manual', dedicated: false })).toBe('manual');
    expect(planAllocationMode({ allocationMode: 'automatic', dedicated: true })).toBe('automatic');
  });

  it('defaults dedicated to manual and shared to automatic', () => {
    expect(planAllocationMode({ dedicated: true })).toBe('manual');
    expect(planAllocationMode({ dedicated: false })).toBe('automatic');
    expect(planAllocationMode({})).toBe('automatic');
  });

  it('isManualAllocation mirrors the resolved mode', () => {
    expect(isManualAllocation({ dedicated: true })).toBe(true);
    expect(isManualAllocation({ allocationMode: 'automatic', dedicated: true })).toBe(false);
  });
});
