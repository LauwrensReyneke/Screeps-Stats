import { describe, expect, it } from 'vitest';
import {
  bankOf, usableBank, bankTargetOf, bankDelta, atCap, budgetUnderCap, upgradingUnderCap, storedEnergy,
  RCL8_CAP, AT_CAP_MIN, BANK_TARGET, TERMINAL_RESERVE, CREDIT_FLOOR,
  msPerTick, progressEta, creditBurn, trueCpu, upgradeStats, isStarved,
} from '../derive.js';

describe('the bank', () => {
  it('reads a live room and a history point alike', () => {
    expect(bankOf({ storageEnergy: 40_000, terminalEnergy: 6000 })).toBe(46_000);
    expect(bankOf({ storage_energy: 40_000, terminal_energy: 6000 })).toBe(46_000);
    expect(bankOf(null)).toBe(0);
    expect(storedEnergy({ storageEnergy: 1, terminalEnergy: 2 })).toBe(3);
  });
  it('leaves the terminal reserve out of what can be spent', () => {
    expect(usableBank({ storageEnergy: 40_000, terminalEnergy: 6000 })).toBe(40_000 + 6000 - TERMINAL_RESERVE);
    expect(usableBank({ storageEnergy: 40_000, terminalEnergy: 1000 })).toBe(40_000);
  });
  it('uses the room\'s own target, else the default', () => {
    expect(bankTargetOf({ budget: { target: 50_000 } })).toBe(50_000);
    expect(bankTargetOf({})).toBe(BANK_TARGET);
  });
  it('measures the change over a series', () => {
    expect(bankDelta([{ storage_energy: 10 }, { storage_energy: 5 }, { storage_energy: 30, terminal_energy: 5 }])).toBe(25);
    expect(bankDelta([{ storage_energy: 10 }])).toBeNull();
  });
});

describe('the RCL8 cap', () => {
  it('counts 14 and over as at the cap', () => {
    expect(RCL8_CAP).toBe(15);
    expect(atCap(AT_CAP_MIN)).toBe(true);
    expect(atCap(13.9)).toBe(false);
  });
  it('flags a budget held under the cap, only at RCL8', () => {
    expect(budgetUnderCap({ owned: true, rcl: 8, budget: { allowance: 14.4 } })).toBe(true);
    expect(budgetUnderCap({ owned: true, rcl: 8, budget: { allowance: 14.6 } })).toBe(false);
    expect(budgetUnderCap({ owned: true, rcl: 7, budget: { allowance: 2 } })).toBe(false);
    expect(budgetUnderCap({ owned: true, rcl: 8 })).toBe(false);
  });
  it('judges upgrading by the rate held, not one frame', () => {
    const room = { owned: true, rcl: 8, upgradePerTick: 0 };
    const now = Date.now();
    const series = Array.from({ length: 12 }, (_, i) => ({ ts: now - (11 - i) * 60_000, upgrade_per_tick: i === 11 ? 0 : 15 }));
    expect(upgradeStats(room, series).recent).toBe(15);
    expect(upgradingUnderCap(room, series)).toBe(false);
    expect(upgradingUnderCap(room, series.map((p) => ({ ...p, upgrade_per_tick: 9 })))).toBe(true);
    expect(upgradingUnderCap({ ...room, rcl: 7 }, [])).toBe(false);
  });
});

describe('rates and ETAs', () => {
  it('estimates milliseconds per tick', () => {
    expect(msPerTick([{ tick: 100, ts: 0 }, { tick: 200, ts: 300_000 }])).toBe(3000);
    expect(msPerTick([{ tick: 100, ts: 0 }])).toBeNull();
  });
  it('projects progress within one level only', () => {
    const rows = [
      { tick: 100, ts: 0, p: 0, t: 1000, l: 3 },
      { tick: 200, ts: 300_000, p: 100, t: 1000, l: 3 },
    ];
    const eta = progressEta(rows, { progress: 'p', total: 't', level: 'l' });
    expect(eta.perTick).toBe(1);
    expect(eta.ticksLeft).toBe(900);
    expect(eta.msLeft).toBe(900 * 3000);
  });
  it('turns a falling balance into days to the reserve', () => {
    const day = 86_400_000;
    const burn = creditBurn([{ ts: 0, credits: CREDIT_FLOOR + 2_000_000 }, { ts: day, credits: CREDIT_FLOOR + 1_000_000 }]);
    expect(burn.perDay).toBe(-1_000_000);
    expect(burn.daysToFloor).toBe(1);
  });
  it('has no runway when credits are not falling', () => {
    expect(creditBurn([{ ts: 0, credits: 5e6 }, { ts: 86_400_000, credits: 6e6 }]).daysToFloor).toBeNull();
  });
  it('measures CPU from the bucket', () => {
    const rows = [
      { tick: 100, bucket_last: 5000, cpu_limit: 20 },
      { tick: 300, bucket_last: 5400, cpu_limit: 20 },
    ];
    expect(trueCpu(rows)).toEqual({ value: 18, source: 'bucket' });
  });
});

describe('starved rooms', () => {
  it('only counts a room with storage', () => {
    expect(isStarved({ owned: true, rcl: 6, storageEnergy: 100 })).toBe(true);
    expect(isStarved({ owned: true, rcl: 3, storageEnergy: 100 })).toBe(false);
    expect(isStarved({ owned: true, rcl: 6, policy: 'bootstrap', storageEnergy: 100 })).toBe(false);
  });
});
