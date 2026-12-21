import { describe, expect, it } from 'vitest';
import { roomVitals, vitalCols, medianRoomCpu } from '../roomVitals.js';

const room = { name: 'W1N1', owned: true, rcl: 8, energy: 100, energyCapacity: 1000, storageEnergy: 60_000, cpuTotal: 3, towerCount: 2, towerEnergy: 400 };

describe('room vitals', () => {
  it('judges spawn energy, towers and CPU', () => {
    const v = roomVitals(room, { medianCpu: 1 });
    expect(v.spawn).toMatchObject({ text: '10%', status: 'critical' });
    expect(v.towers.status).toBe('warning');
    expect(v.cpu.status).toBe('warning');
    expect(v.threat.status).toBe('good');
  });
  it('reads the controller at the cap from the frame without history', () => {
    expect(roomVitals({ ...room, upgradePerTick: 15 }).ctl).toMatchObject({ text: '15/15', status: 'good' });
    expect(roomVitals({ ...room, upgradePerTick: 0 }).ctl.status).toBe('critical');
  });
  it('shows Harvest only once a room reports capacity', () => {
    expect(vitalCols([room]).some((c) => c.key === 'harvest')).toBe(false);
    expect(vitalCols([{ ...room, harvestCap: 20 }]).some((c) => c.key === 'harvest')).toBe(true);
  });
  it('takes the median room CPU', () => expect(medianRoomCpu([{ owned: true, cpuTotal: 1 }, { owned: true, cpuTotal: 5 }, { owned: true, cpuTotal: 2 }])).toBe(2));
});
