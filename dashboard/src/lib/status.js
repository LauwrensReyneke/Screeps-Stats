// The OK / Watch / Act calls for each area, in one place: the dashboard's
// tiles and tabs and the /api/summary endpoint both read these, so a person
// and an agent always see the same verdict.

import { CREDIT_FLOOR } from './derive.js';
import { worst } from './health.js';

/** CPU against its target and limit. */
export function cpuStatus(avg, { limit, target }) {
  return avg > limit ? 'critical' : avg > target ? 'warning' : 'good';
}

/**
 * The bucket. With pixels on it cycles 0 -> 10K by design; low is a problem
 * only while CPU runs above its target and nothing refills it.
 */
export function bucketStatus(bucket, avg, { limit, target }) {
  if (bucket < 3000 && avg > limit) return 'critical';
  if (bucket < 3000 && avg > target) return 'warning';
  return 'good';
}

/** Credits against the reserve the bot buys down to, and how fast they go. */
export function creditsStatus(credits, daysToFloor) {
  if (credits < CREDIT_FLOOR) return 'critical';
  if (daysToFloor !== null && daysToFloor !== undefined) {
    if (daysToFloor < 3) return 'critical';
    if (daysToFloor < 7) return 'warning';
  }
  return 'good';
}

/**
 * Energy: rooms short of a buffer, the share of income reaching
 * controllers, and whether budgets hold RCL8 rooms under the 15 cap (the same
 * call as the Energy line of "What limits GCL").
 */
export function energyStatus({ shortRooms, upgradeShare, energyLever }) {
  return worst(
    shortRooms >= 5 ? 'critical' : shortRooms >= 2 ? 'warning' : 'good',
    upgradeShare === null || upgradeShare === undefined || upgradeShare >= 0.45 ? 'good' : 'warning',
    energyLever && energyLever.tone !== 'emerald' ? 'warning' : 'good',
  );
}

/** Energy lost against what comes in: under 8% is fine, over 15% a problem. */
export function wasteStatus(lost, potential) {
  if (!potential) return 'neutral';
  const share = lost / potential;
  return share <= 0.08 ? 'good' : share <= 0.15 ? 'warning' : 'critical';
}

/** Rooms short of a buffer: in deficit or bootstrapping. */
export const isShort = (r) => r.policy === 'deficit' || r.policy === 'bootstrap';

/** RCL8 rooms whose budget holds upgrading under the 15 cap. */
export const underCapRooms = (rooms) => rooms.filter((r) => r.owned && r.rcl >= 8 && r.budget && r.budget.allowance < 14.5);
