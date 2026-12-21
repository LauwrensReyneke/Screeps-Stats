// Each room against each vital, as status cells: the rooms table's "Vitals"
// columns (the health matrix that was a panel of its own until 2026-12-19).
// Pure, so the thresholds are tested.
//
//   Spawn       extensions and spawns filled: under 30% Act, under 70% Watch
//   Bank        storage + terminal: starved Act, deficit Watch
//   Trend       bank change over the range: falling by more than a tenth Watch
//   Controller  RCL8: the rate held against the cap (none Act, under it Watch);
//               below: progress to the next level
//   Harvest     what the sources gave against capacity (bot ECO-37)
//   Towers      energy per tower: under 500 Watch, Act under attack
//   CPU         the room's CPU: over twice the colony median Watch
//   Threat      hostiles: attacking Act, present Watch

import { storedEnergy, bankDelta, isStarved, towerFill, upgradeStats, atCap, GAP_WARN, TOWERS_READY, RCL8_CAP } from './derive.js';

export const VITAL_COLS = [
  { key: 'spawn', label: 'Spawn', title: 'Spawn energy filled' },
  { key: 'bank', label: 'Bank', title: 'Storage + terminal energy' },
  { key: 'trend', label: 'Trend', title: 'Bank change over the range' },
  { key: 'ctl', label: 'Controller', title: 'Upgrade rate (RCL8) or progress to the next level' },
  { key: 'harvest', label: 'Harvest', title: 'Harvested against source capacity', needsCap: true },
  { key: 'towers', label: 'Towers', title: 'Energy per tower' },
  { key: 'cpu', label: 'CPU', title: 'Room CPU' },
  { key: 'threat', label: 'Threat', title: 'Hostile creeps' },
];

const compact = (v) => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(v);
const signed = (v) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${compact(Math.abs(v))}`;
const pct = (v) => `${Math.round(v * 100)}%`;

/** The vitals' columns for these rooms (Harvest only once any room reports capacity). */
export function vitalCols(rooms) {
  const hasCap = (rooms || []).some((r) => r.owned && r.harvestCap);
  return VITAL_COLS.filter((c) => !c.needsCap || hasCap);
}

export function medianRoomCpu(rooms) {
  const v = (rooms || []).filter((r) => r.owned).map((r) => r.cpuTotal || 0).filter((x) => x > 0).sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length / 2)] : 0;
}

/**
 * One room's cells: { [key]: { v, text, status, note? } | null } (null: not
 * measured for this room).
 */
export function roomVitals(r, { series = [], ledger = {}, medianCpu = 0 } = {}) {
  const fill = r.energyCapacity ? r.energy / r.energyCapacity : null;
  const stored = storedEnergy(r);
  const delta = bankDelta(series);
  const tf = towerFill(r);
  const cpu = Number(r.cpuTotal) || 0;
  const out = {
    spawn: fill === null ? null : { v: fill, text: pct(fill), status: fill >= 0.7 ? 'good' : fill >= 0.3 ? 'warning' : 'critical' },
    bank: { v: stored, text: compact(stored), status: isStarved(r) ? 'critical' : r.policy === 'deficit' ? 'warning' : 'good', note: r.policy || '' },
    trend: delta === null ? null : { v: delta, text: signed(delta), status: delta < 0 && -delta > Math.max(1000, stored * 0.1) ? 'warning' : 'good' },
    towers: tf === null ? null : { v: tf, text: compact(Math.round(tf)), status: tf < TOWERS_READY ? (r.hostiles > 0 ? 'critical' : 'warning') : 'good', note: `${r.towerCount} tower${r.towerCount === 1 ? '' : 's'}` },
    cpu: { v: cpu, text: cpu.toFixed(1), status: medianCpu && cpu > medianCpu * 2 ? 'warning' : 'good', note: `median ${medianCpu.toFixed(1)}` },
    threat: { v: r.hostiles || 0, text: r.hostiles ? String(r.hostiles) : '—', status: r.hostileOffence > 0 ? 'critical' : r.hostiles > 0 ? 'warning' : 'good' },
  };
  if (r.rcl >= 8) {
    // Held over the last few points, not the frame's 20 ticks (an upgrader
    // being replaced reads as 0); gaps noted.
    const u = upgradeStats(r, series);
    const gaps = u.gapShare !== null && u.gapShare >= GAP_WARN ? `, stopped ${pct(u.gapShare)} of the range` : '';
    out.ctl = {
      v: u.recent, text: `${u.recent.toFixed(0)}/${RCL8_CAP}`,
      status: atCap(u.recent) && !gaps ? 'good' : u.recent < 1 ? 'critical' : 'warning',
      note: `upgrade a tick against the cap${u.usual !== null ? `, usually ${u.usual.toFixed(0)}` : ''}${gaps}`,
    };
  } else {
    const share = r.controllerProgressTotal ? r.controllerProgress / r.controllerProgressTotal : 0;
    out.ctl = { v: share, text: pct(share), status: 'good', note: `to RCL ${r.rcl + 1}` };
  }
  if (r.harvestCap) {
    const harvest = Number(ledger[r.name]?.harvest) || 0;
    const share = harvest / r.harvestCap;
    out.harvest = { v: share, text: pct(Math.min(1, share)), status: share >= 0.9 ? 'good' : share >= 0.7 ? 'warning' : 'critical', note: `${harvest.toFixed(1)} of ${r.harvestCap}/t` };
  } else {
    out.harvest = null;
  }
  return out;
}
