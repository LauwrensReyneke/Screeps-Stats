// One status per room and per area of the colony, so the Overview, the view
// tabs, the rooms table (its Vitals too) and /api/summary agree on what is
// fine, what to watch and what to act on.
//
// The rooms table's Vitals cells (lib/roomVitals.js) take their Watch and Act
// from the same causes as below, so a room is never OK beside a red cell:
// a cell is coloured only for a cause the room's own state counts.

import { CONTROLLER_DOWNGRADE, isStarved, towersLow, towerFill, storedEnergy, upgradeStats } from './derive.js';

export const LEVEL_RANK = { good: 0, neutral: 0, none: 0, warning: 1, critical: 2 };

/** The worse of several levels. */
export function worst(...levels) {
  return levels.reduce((a, b) => (LEVEL_RANK[b] > LEVEL_RANK[a] ? b : a), 'good');
}

// Spawn energy is a reading at one moment: a room spending on a creep drains
// its extensions for a few ticks, so one low frame means nothing. Held under
// this share for the last hour, it does: spawning waits on energy.
export const SPAWN_LOW = 0.3;
const HOUR_MS = 3_600_000;
const HELD_POINTS = 3;

/**
 * Spawn energy filled, held over the last hour of the room's series (the
 * median), with whether that is a held reading or the frame's moment.
 * @returns {{ fill: number|null, held: boolean }}
 */
export function heldSpawnFill(room, series) {
  const pts = (series || []).filter((p) => Number(p.energy_cap) > 0);
  if (pts.length) {
    const last = Number(pts.at(-1).ts);
    const hour = pts.filter((p) => Number(p.ts) >= last - HOUR_MS).map((p) => Number(p.energy) / Number(p.energy_cap));
    if (hour.length >= HELD_POINTS) {
      const s = [...hour].sort((a, b) => a - b);
      return { fill: Math.min(1, s[Math.floor(s.length / 2)]), held: true };
    }
  }
  const frame = room?.energyCapacity ? Math.min(1, room.energy / room.energyCapacity) : null;
  return { fill: frame, held: false };
}

/**
 * An RCL8 room that held almost no upgrading over the last hour although its
 * budget allows some and it is not rebuilding: an upgrader missing, not a
 * plan. (Rooms the budget holds back are the energy lever's, not a fault.)
 */
export function upgradingStopped(room, series) {
  if (!room?.owned || room.rcl < 8 || !series || series.length < HELD_POINTS) return false;
  if (['staging', 'deconstructing', 'rebuilding'].includes(room.layout?.stage)) return false;
  const allowance = room.budget ? Number(room.budget.allowance) : null;
  if (allowance !== null && allowance < 5) return false;
  return upgradeStats(room, series).recent < 1;
}

/**
 * A room's state and why, most severe first. With its history (series), the
 * sustained causes count too: spawn energy held low, upgrading stopped.
 * @returns {{level: 'good'|'warning'|'critical', reasons: {level: string, text: string, key: string}[]}}
 */
export function roomHealth(room, series = null) {
  const reasons = [];
  const add = (level, text, key) => reasons.push({ level, text, key });
  if (!room) return { level: 'good', reasons };

  for (const d of room.distress || []) add('critical', d, 'distress');
  if (room.hostileOffence > 0) add('critical', `under attack: ${room.hostiles} hostiles`, 'threat');
  else if (room.hostiles > 0) add('warning', `${room.hostiles} hostile${room.hostiles === 1 ? '' : 's'}`, 'threat');
  if (towersLow(room)) add(room.hostiles > 0 ? 'critical' : 'warning', `towers at ${Math.round(towerFill(room))} energy`, 'towers');
  const full = CONTROLLER_DOWNGRADE[room.rcl];
  if (room.owned && full && room.ticksToDowngrade && room.ticksToDowngrade < full * 0.5
      && !(room.distress || []).some((d) => /downgrad/.test(d))) {
    add('critical', 'controller decaying', 'ctl');
  }
  if (isStarved(room)) add('warning', `starved: ${Math.round(storedEnergy(room) / 100) / 10}K stored`, 'bank');
  else if (room.policy === 'deficit') add('warning', 'energy deficit', 'bank');

  if (series && room.owned) {
    const spawn = heldSpawnFill(room, series);
    if (spawn.held && spawn.fill !== null && spawn.fill < SPAWN_LOW) {
      add('warning', `spawn energy under ${Math.round(SPAWN_LOW * 100)}% for an hour (${Math.round(spawn.fill * 100)}%)`, 'spawn');
    }
    if (upgradingStopped(room, series)) add('warning', 'upgrading stopped although the budget allows it', 'ctl');
  }

  reasons.sort((a, b) => LEVEL_RANK[b.level] - LEVEL_RANK[a.level]);
  return { level: reasons.reduce((l, r) => worst(l, r.level), 'good'), reasons };
}

export const STATUS_WORD = { good: 'OK', warning: 'Watch', critical: 'Act', neutral: '', none: '' };
