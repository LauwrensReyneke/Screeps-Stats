import { describe, expect, it } from 'vitest';
import {
  metricSeries, creditTrends, energyTrends, remoteTrends, systemTrends, topBranches, branchTrends, branchMoves, shiftSeries,
} from '../trends.js';

const rows = [
  { ts: 1000, memory_bytes: 2048, total_creeps: 40, cpu_per_creep: 0.3,
    metrics: { credit_energyBuy: 2, credit_boostBuy: 1, credit_other: -0.5, credit_sales: 3, credit_net: -0.5, energy_harvest: 200, energy_upgrade: 120, remoteEnergy: 10, remoteCpu: 2, remoteOps: 1 },
    profile: { 'upgrader:none|logic': 0.08, 'upgrader:none|tick': 3 } },
  { ts: 2000, memory_bytes: 3072, total_creeps: 42, cpu_per_creep: 0.25,
    metrics: { credit_energyBuy: 4, credit_other: 0.25, credit_sales: 1, credit_net: -3, energy_harvest: 210, remoteEnergy: 12, remoteCpu: 0.01 },
    profile: { 'upgrader:none|logic': 0.03 } },
  { ts: 3000, metrics: null },
];

describe('trends from history', () => {
  it('reads a metric and skips points without it', () => {
    expect(metricSeries(rows, 'credit_boostBuy')).toEqual([[1000, 1]]);
  });
  it('turns credits into a day at the measured tick length', () => {
    const c = creditTrends(rows, 3000); // 28,800 ticks a day
    expect(c.unit).toBe('/day');
    expect(c.spend[0].data).toEqual([[1000, 2 * 28800], [2000, 4 * 28800]]);
    // Fees are the negative side of credit_other only.
    expect(c.spend.at(-1).data).toEqual([[1000, 0.5 * 28800], [2000, 0]]);
    expect(creditTrends(rows, null).unit).toBe('/t');
  });
  it('splits energy into income and uses', () => {
    const e = energyTrends(rows);
    expect(e.income[0].data).toEqual([[1000, 200], [2000, 210]]);
    expect(e.uses[0].data).toEqual([[1000, 120]]);
  });
  it('gives remote energy per CPU only where CPU was measured', () => {
    expect(remoteTrends(rows).perCpu[0].data).toEqual([[1000, 5]]);
  });
  it('reads Memory in KB, creeps and CPU a creep', () => {
    const s = systemTrends(rows);
    expect(s.memory[0].data).toEqual([[1000, 2], [2000, 3]]);
    expect(s.creeps[0].data.length).toBe(2);
  });
  it('ranks branches by CPU a tick and follows their logic a run', () => {
    expect(topBranches([{ key: 'a', perTick: 1 }, { key: 'b', perTick: 3 }], 1)).toEqual(['b']);
    expect(branchTrends(rows, ['upgrader:none'])[0].data).toEqual([[1000, 0.08], [2000, 0.03]]);
  });
  it('names the branches a deploy moved most', () => {
    const m = branchMoves({ 'upgrader:none': 0.08, 'lorry:nap': 0.07, 'miner:none': 0.04 }, { 'upgrader:none': 0.03, 'lorry:nap': 0.065, 'miner:none': 0.04 }, 2);
    expect(m.map((x) => x.key)).toEqual(['upgrader:none', 'lorry:nap']);
    expect(m[0].change).toBeCloseTo(-0.625);
  });
  it('shifts a previous period onto this one', () => {
    expect(shiftSeries([[1, 5]], 100)).toEqual([[101, 5]]);
  });
});
