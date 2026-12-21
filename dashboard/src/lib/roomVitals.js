// Each room against each vital, as cells: the rooms table's "Vitals" columns.
//
// One set of rules with the room's own state (lib/health.js): a cell turns
// Watch or Act only for a cause the room's state counts, so a room never
// reads OK beside a red cell. Judged vitals show OK otherwise; context
// measures (bank trend, harvest, CPU against the median) print their value
// without a fault colour, since none of them alone is a room to act on.
//
//   Spawn       spawn energy held over the last hour (one frame is a moment:
//               a room spending on a creep drains it): Watch under 30%
//   Bank        storage + terminal: starved or in deficit, Watch
//   Trend       bank change over the range (context)
//   Controller  decaying Act; RCL8 upgrading stopped although the budget
//               allows it, Watch; held under the cap by its budget is the
//               energy lever's (context, printed against the cap)
//   Harvest     what the sources gave against capacity (context, bot ECO-37)
//   Towers      energy per tower: under 500 Watch, Act under attack
//   CPU         the room's CPU against the colony median (context)
//   Threat      hostiles: attacking Act, present Watch

import { storedEnergy, bankDelta, towerFill, upgradeStats, RCL8_CAP } from './derive.js';
import { roomHealth, heldSpawnFill, worst } from './health.js';

export const VITAL_COLS = [
  { key: 'spawn', label: 'Spawn', title: 'Spawn energy filled, held over the last hour' },
  { key: 'bank', label: 'Bank', title: 'Storage + terminal energy' },
  { key: 'trend', label: 'Trend', title: 'Bank change over the range' },
  { key: 'ctl', label: 'Controller', title: 'Upgrade rate held (RCL8) or progress to the next level' },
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
 * measured for this room). status is good | warning | critical for a judged
 * vital, none for a context measure.
 */
export function roomVitals(r, { series = [], ledger = {}, medianCpu = 0 } = {}) {
  const h = roomHealth(r, series);
  // A judged vital's state: the worst of the room's reasons with its cause.
  const stateOf = (key) => h.reasons.filter((x) => x.key === key).reduce((l, x) => worst(l, x.level), 'good');
  const why = (key) => h.reasons.filter((x) => x.key === key).map((x) => x.text).join(', ');

  const spawn = heldSpawnFill(r, series);
  const stored = storedEnergy(r);
  const delta = bankDelta(series);
  const tf = towerFill(r);
  const cpu = Number(r.cpuTotal) || 0;
  const out = {
    spawn: spawn.fill === null ? null : {
      v: spawn.fill, text: pct(spawn.fill), status: stateOf('spawn'),
      note: [spawn.held ? 'median over the last hour' : 'this moment (not enough history to judge)', why('spawn')].filter(Boolean).join(' · '),
    },
    bank: { v: stored, text: compact(stored), status: stateOf('bank'), note: why('bank') || r.policy || '' },
    trend: delta === null ? null : { v: delta, text: signed(delta), status: 'none', note: 'change over the range' },
    towers: tf === null ? null : { v: tf, text: compact(Math.round(tf)), status: stateOf('towers'), note: `${r.towerCount} tower${r.towerCount === 1 ? '' : 's'}` },
    cpu: { v: cpu, text: cpu.toFixed(1), status: 'none', note: `colony median ${medianCpu.toFixed(1)}${medianCpu && cpu > medianCpu * 2 ? ', over twice it' : ''}` },
    threat: { v: r.hostiles || 0, text: r.hostiles ? String(r.hostiles) : '—', status: stateOf('threat') },
  };
  if (r.rcl >= 8) {
    const u = upgradeStats(r, series);
    out.ctl = {
      v: u.recent, text: `${u.recent.toFixed(0)}/${RCL8_CAP}`, status: stateOf('ctl'),
      note: [why('ctl'), `held over the last hour${u.usual !== null ? `, usually ${u.usual.toFixed(0)}` : ''}`, r.budget ? `budget allows ${Number(r.budget.allowance).toFixed(1)}` : null].filter(Boolean).join(' · '),
    };
  } else {
    const share = r.controllerProgressTotal ? r.controllerProgress / r.controllerProgressTotal : 0;
    out.ctl = { v: share, text: pct(share), status: stateOf('ctl'), note: why('ctl') || `to RCL ${r.rcl + 1}` };
  }
  if (r.harvestCap) {
    const harvest = Number(ledger[r.name]?.harvest) || 0;
    const share = harvest / r.harvestCap;
    out.harvest = { v: share, text: pct(Math.min(1, share)), status: 'none', note: `${harvest.toFixed(1)} of ${r.harvestCap}/t` };
  } else {
    out.harvest = null;
  }
  return { cells: out, level: h.level };
}
