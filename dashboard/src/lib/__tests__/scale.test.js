import { describe, expect, it } from 'vitest';
import { niceBounds, niceStep } from '../scale.js';

describe('axis bounds that hold still', () => {
  it('picks round steps', () => {
    expect(niceStep(100)).toBe(25);
    expect(niceStep(7)).toBe(2);
    expect(niceStep(0)).toBe(1);
  });
  it('starts at zero when the data comes near it', () => {
    expect(niceBounds([2, 9, 14.5])).toMatchObject({ min: 0 });
  });
  it('fits a level that moves a few percent', () => {
    const b = niceBounds([20_100_000, 20_350_000]);
    expect(b.min).toBeGreaterThan(19_000_000);
    expect(b.max).toBeGreaterThanOrEqual(20_350_000);
  });
  it('does not move for a small change inside a step', () => {
    const a = niceBounds([15.2, 16.1, 17.3]);
    const b = niceBounds([15.21, 16.0, 17.31]);
    expect(b).toEqual(a);
  });
  it('handles a flat or empty series', () => {
    expect(niceBounds([5, 5]).max).toBeGreaterThan(5);
    expect(niceBounds([])).toEqual({ min: 0, max: 1, step: 0.25 });
  });
  it('keeps negative values (energy drawn down)', () => {
    const b = niceBounds([-40, 12]);
    expect(b.min).toBeLessThanOrEqual(-40);
    expect(b.max).toBeGreaterThanOrEqual(12);
  });
});
