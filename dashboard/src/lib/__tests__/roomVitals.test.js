import { describe, expect, it } from 'vitest';
import { roomVitals, vitalCols, medianRoomCpu } from '../roomVitals.js';
import { roomHealth, heldSpawnFill, LEVEL_RANK } from '../health.js';

const now = 1_800_000_000_000;
const room = { name: 'W1N1', owned: true, rcl: 8, energy: 100, energyCapacity: 1000, storageEnergy: 60_000, cpuTotal: 3, towerCount: 2, towerEnergy: 1200, upgradePerTick: 15 };
const hourOf = (fill, n = 6) => Array.from({ length: n }, (_, i) => ({ ts: now - (n - 1 - i) * 600_000, energy: fill * 1000, energy_cap: 1000, upgrade_per_tick: 15 }));

describe('spawn energy is judged on what the room held', () => {
  it('ignores one low frame', () => {
    const v = roomVitals(room, { series: hourOf(0.9) });
    expect(v.cells.spawn).toMatchObject({ text: '90%', status: 'good' });
    expect(v.level).toBe('good');
  });
  it('flags an hour held under 30%, in the cell and the room alike', () => {
    const series = hourOf(0.2);
    expect(heldSpawnFill(room, series)).toEqual({ fill: 0.2, held: true });
    const v = roomVitals(room, { series });
    expect(v.cells.spawn.status).toBe('warning');
    expect(v.level).toBe('warning');
    expect(roomHealth(room, series).reasons[0].text).toMatch(/spawn energy under 30%/);
  });
  it('does not judge a moment without history', () => {
    const v = roomVitals(room, { series: [] });
    expect(v.cells.spawn.status).toBe('good');
    expect(v.cells.spawn.note).toMatch(/this moment/);
  });
});

describe('a cell is never worse than its room', () => {
  const cases = [
    room,
    { ...room, hostiles: 2, hostileOffence: 5, towerEnergy: 100 },
    { ...room, storageEnergy: 100, rcl: 6 },
    { ...room, policy: 'deficit' },
    { ...room, upgradePerTick: 0, budget: { allowance: 15 } },
    { ...room, upgradePerTick: 0, budget: { allowance: 2 } },
    { ...room, rcl: 5, ticksToDowngrade: 100 },
  ];
  it.each(cases.map((c, i) => [i, c]))('case %i', (_, r) => {
    const series = hourOf(0.1).map((p) => ({ ...p, upgrade_per_tick: r.upgradePerTick }));
    const v = roomVitals(r, { series, medianCpu: 1 });
    const worstCell = Object.values(v.cells).filter(Boolean).reduce((m, c) => Math.max(m, LEVEL_RANK[c.status] ?? 0), 0);
    expect(worstCell).toBeLessThanOrEqual(LEVEL_RANK[v.level]);
  });
});

describe('context measures carry no fault colour', () => {
  it('prints CPU, trend and harvest plain', () => {
    const r = { ...room, cpuTotal: 9, harvestCap: 20 };
    const v = roomVitals(r, { series: hourOf(0.9), medianCpu: 1, ledger: { W1N1: { harvest: 5 } } });
    expect(v.cells.cpu.status).toBe('none');
    expect(v.cells.cpu.note).toMatch(/over twice/);
    expect(v.cells.harvest.status).toBe('none');
  });
  it('leaves a budget held under the cap to the energy lever', () => {
    const r = { ...room, upgradePerTick: 2, budget: { allowance: 2 } };
    const series = hourOf(0.9).map((p) => ({ ...p, upgrade_per_tick: 2 }));
    expect(roomVitals(r, { series }).cells.ctl.status).toBe('good');
  });
  it('flags upgrading stopped although the budget allows it', () => {
    const r = { ...room, upgradePerTick: 0, budget: { allowance: 15 } };
    const series = hourOf(0.9).map((p) => ({ ...p, upgrade_per_tick: 0 }));
    expect(roomVitals(r, { series }).cells.ctl.status).toBe('warning');
  });
});

describe('columns and medians', () => {
  it('shows Harvest only once a room reports capacity', () => {
    expect(vitalCols([room]).some((c) => c.key === 'harvest')).toBe(false);
    expect(vitalCols([{ ...room, harvestCap: 20 }]).some((c) => c.key === 'harvest')).toBe(true);
  });
  it('takes the median room CPU', () => expect(medianRoomCpu([{ owned: true, cpuTotal: 1 }, { owned: true, cpuTotal: 5 }, { owned: true, cpuTotal: 2 }])).toBe(2));
});
