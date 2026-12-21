import { describe, expect, it } from 'vitest';
import { monotonePath, monotoneTangents, monotoneArea } from '../smooth.js';

// The curve's value on segment i at t in [0, 1] (cubic Hermite).
function hermite(p0, p1, m0, m1, t) {
  const h = p1[0] - p0[0];
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p0[1] + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * p1[1] + (t3 - t2) * h * m1;
}

describe('smooth lines never invent values', () => {
  const cases = {
    spike: [[0, 0], [1, 0], [2, 10], [3, 0], [4, 0]],
    step: [[0, 1], [1, 1], [2, 5], [3, 5], [4, 5]],
    ramp: [[0, 0], [1, 1], [2, 4], [3, 9], [4, 16]],
    zigzag: [[0, 3], [1, -2], [2, 4], [3, -1], [4, 0]],
  };
  for (const [name, pts] of Object.entries(cases)) {
    it(`${name}: each segment stays within its two points`, () => {
      const m = monotoneTangents(pts);
      for (let i = 0; i < pts.length - 1; i++) {
        const lo = Math.min(pts[i][1], pts[i + 1][1]) - 1e-9;
        const hi = Math.max(pts[i][1], pts[i + 1][1]) + 1e-9;
        for (let t = 0; t <= 1; t += 0.05) {
          const y = hermite(pts[i], pts[i + 1], m[i], m[i + 1], t);
          expect(y).toBeGreaterThanOrEqual(lo);
          expect(y).toBeLessThanOrEqual(hi);
        }
      }
    });
  }
  it('passes through every point', () => {
    const d = monotonePath([[0, 0], [10, 5], [20, 2]]);
    expect(d.startsWith('M0,0C')).toBe(true);
    expect(d).toContain(' 10,5C');
    expect(d.endsWith(' 20,2')).toBe(true);
  });
  it('draws two points straight and fewer as nothing', () => {
    expect(monotonePath([[0, 0], [1, 1]])).toBe('M0,0L1,1');
    expect(monotonePath([[0, 0]])).toBe('');
    expect(monotonePath([])).toBe('');
  });
  it('closes an area to its baseline', () => {
    expect(monotoneArea([[0, 5], [1, 3], [2, 4]], 10)).toMatch(/L2,10L0,10Z$/);
  });
});
