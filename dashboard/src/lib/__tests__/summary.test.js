import { describe, expect, it } from 'vitest';
import { buildSummary, summaryText } from '../summary.js';
import { validate, diff, SETTINGS } from '../strategy.js';

const data = {
  tick: 1000,
  cpu: { used: 15, limit: 20, bucket: 9000, gates: { remoteSpawn: 18, pixels: 17 } },
  global: { gcl: { level: 10, progress: 500, progressTotal: 1000 }, credits: 5_000_000 },
  rooms: [
    { name: 'W1N1', owned: true, rcl: 8, storageEnergy: 100_000, terminalEnergy: 10_000, energy: 300, energyCapacity: 300, creeps: 10 },
    { name: 'W2N1', owned: true, rcl: 5, storageEnergy: 50, energy: 10, energyCapacity: 300, creeps: 2, hostiles: 1 },
  ],
};

describe('/api/summary', () => {
  it('builds a verdict from a bare frame', () => {
    const s = buildSummary({ data, history: [], range: '24h', now: 0 });
    expect(s).toBeTruthy();
    expect(typeof summaryText(s)).toBe('string');
    expect(summaryText(s).length).toBeGreaterThan(20);
  });
  it('returns null without data', () => expect(buildSummary({ data: null })).toBeNull());
});

describe('strategy settings', () => {
  it('rejects an unknown setting', () => expect(validate('nope', 1).error).toBeTruthy());
  it('checks every setting\'s default against its own rule', () => {
    for (const s of SETTINGS) {
      const v = validate(s.key, s.def);
      expect(v.error, `${s.key}`).toBeUndefined();
    }
  });
  it('lists only what would change', () => {
    const values = Object.fromEntries(SETTINGS.map((s) => [s.key, s.def]));
    expect(diff(values, values)).toEqual([]);
  });
});
