import { describe, expect, it } from 'vitest';
import { cpuStatus, bucketStatus, creditsStatus, energyStatus, wasteStatus, underCapRooms } from '../status.js';
import { roomHealth, worst } from '../health.js';
import { CREDIT_FLOOR } from '../derive.js';

describe('OK / Watch / Act', () => {
  it('judges CPU against target and limit', () => {
    expect(cpuStatus(17, { limit: 20, target: 18 })).toBe('good');
    expect(cpuStatus(19, { limit: 20, target: 18 })).toBe('warning');
    expect(cpuStatus(21, { limit: 20, target: 18 })).toBe('critical');
  });
  it('only minds a low bucket when CPU runs over', () => {
    expect(bucketStatus(1000, 17, { limit: 20, target: 18 })).toBe('good');
    expect(bucketStatus(1000, 19, { limit: 20, target: 18 })).toBe('warning');
  });
  it('judges credits by the reserve and the runway', () => {
    expect(creditsStatus(CREDIT_FLOOR - 1, null)).toBe('critical');
    expect(creditsStatus(5e6, 2)).toBe('critical');
    expect(creditsStatus(5e6, 5)).toBe('warning');
    expect(creditsStatus(5e6, null)).toBe('good');
  });
  it('judges energy by short rooms and the share reaching controllers', () => {
    expect(energyStatus({ shortRooms: 0, upgradeShare: 0.6, energyLever: null })).toBe('good');
    expect(energyStatus({ shortRooms: 2, upgradeShare: 0.6, energyLever: null })).toBe('warning');
    expect(energyStatus({ shortRooms: 5, upgradeShare: 0.6, energyLever: null })).toBe('critical');
    expect(energyStatus({ shortRooms: 0, upgradeShare: 0.3, energyLever: null })).toBe('warning');
  });
  it('judges waste as a share', () => {
    expect(wasteStatus(5, 100)).toBe('good');
    expect(wasteStatus(10, 100)).toBe('warning');
    expect(wasteStatus(20, 100)).toBe('critical');
    expect(wasteStatus(5, 0)).toBe('neutral');
  });
  it('uses the shared budget rule for rooms under the cap', () => {
    const rooms = [
      { name: 'A', owned: true, rcl: 8, budget: { allowance: 10 } },
      { name: 'B', owned: true, rcl: 8, budget: { allowance: 15 } },
      { name: 'C', owned: true, rcl: 6, budget: { allowance: 1 } },
    ];
    expect(underCapRooms(rooms).map((r) => r.name)).toEqual(['A']);
  });
});

describe('room health', () => {
  it('is good with nothing wrong', () => expect(roomHealth({ owned: true, rcl: 8, storageEnergy: 1e5 }).level).toBe('good'));
  it('puts an attack first', () => {
    const h = roomHealth({ owned: true, rcl: 8, storageEnergy: 100, hostiles: 3, hostileOffence: 10 });
    expect(h.level).toBe('critical');
    expect(h.reasons[0].text).toMatch(/under attack/);
  });
  it('takes the worst level', () => expect(worst('good', 'warning', 'critical', 'good')).toBe('critical'));
});
