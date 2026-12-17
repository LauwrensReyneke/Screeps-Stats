// One status per room and per area of the colony, so the Overview, the view
// tabs and the room grid agree on what is fine, what to watch and what to act on.

import { CONTROLLER_DOWNGRADE, isStarved, towersLow, towerFill, storedEnergy } from './derive.js';

export const LEVEL_RANK = { good: 0, neutral: 0, warning: 1, critical: 2 };

/** The worse of several levels. */
export function worst(...levels) {
  return levels.reduce((a, b) => (LEVEL_RANK[b] > LEVEL_RANK[a] ? b : a), 'good');
}

/**
 * A room's state and why, most severe first.
 * @returns {{level: 'good'|'warning'|'critical', reasons: {level: string, text: string}[]}}
 */
export function roomHealth(room) {
  const reasons = [];
  const add = (level, text) => reasons.push({ level, text });
  if (!room) return { level: 'good', reasons };

  for (const d of room.distress || []) add('critical', d);
  if (room.hostileOffence > 0) add('critical', `under attack: ${room.hostiles} hostiles`);
  else if (room.hostiles > 0) add('warning', `${room.hostiles} hostile${room.hostiles === 1 ? '' : 's'}`);
  if (towersLow(room)) add(room.hostiles > 0 ? 'critical' : 'warning', `towers at ${Math.round(towerFill(room))} energy`);
  const full = CONTROLLER_DOWNGRADE[room.rcl];
  if (room.owned && full && room.ticksToDowngrade && room.ticksToDowngrade < full * 0.5
      && !(room.distress || []).some((d) => /downgrad/.test(d))) {
    add('critical', 'controller decaying');
  }
  if (isStarved(room)) add('warning', `starved: ${Math.round(storedEnergy(room) / 100) / 10}K stored`);
  else if (room.policy === 'deficit') add('warning', 'energy deficit');

  reasons.sort((a, b) => LEVEL_RANK[b.level] - LEVEL_RANK[a.level]);
  return { level: reasons.reduce((l, r) => worst(l, r.level), 'good'), reasons };
}

export const STATUS_WORD = { good: 'OK', warning: 'Watch', critical: 'Act', neutral: '' };
