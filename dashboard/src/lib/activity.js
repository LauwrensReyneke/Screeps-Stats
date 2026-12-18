// What a room's spawns and upgraders spend their ticks on (bot lib.activity,
// ECO-45). Shared by the dashboard and /api/summary.

// Upgrader acts, in the order they are shown. Emphasis, not a rainbow: the
// time that upgrades is the accent (boosting, which serves it, a lighter
// step), time lost waiting for energy is amber, the rest step down in grey.
export const ACTS = [
  { key: 'upgrade', label: 'Upgrading', short: 'upgrade', cls: 'bg-indigo-500', hue: 'indigo' },
  { key: 'wait', label: 'Waiting for energy', short: 'wait', cls: 'bg-amber-500', hue: 'amber' },
  { key: 'fetch', label: 'Fetching energy', short: 'fetch', cls: 'bg-slate-500', hue: 'slate' },
  { key: 'move', label: 'Walking to its spot', short: 'walk', cls: 'bg-slate-400', hue: 'slate' },
  { key: 'boost', label: 'Getting boosted', short: 'boost', cls: 'bg-indigo-300', hue: 'indigo' },
  { key: 'recycle', label: 'Going to be recycled', short: 'recycle', cls: 'bg-slate-300', hue: 'slate' },
  { key: 'travel', label: 'Travelling to its room', short: 'travel', cls: 'bg-slate-200', hue: 'slate' },
];
const ACT = Object.fromEntries(ACTS.map((a) => [a.key, a]));
export const actLabel = (key) => ACT[key]?.label || key;

/**
 * A room's upgrader time over the range: the points' acts averaged (each
 * point is already its bucket's average), else the live frame's.
 *
 * @returns {null | {
 *   upgraders: number,        upgraders on an average tick (spawning ones aside)
 *   upgradeShare: number|null, share of upgrader-time spent upgrading
 *   absent: number|null,       share of the range with no upgrader at all
 *   shares: {key,label,cls,value,share}[],
 *   lost: {key,label,share}|null, the act that took most of the rest
 *   points: number }}
 */
export function upgraderTime(room, series) {
  const maps = (series || []).map((p) => p.upgraders).filter((m) => m && typeof m === 'object');
  let acc = {};
  let absent = null;
  if (maps.length) {
    let empty = 0;
    for (const m of maps) {
      let any = 0;
      for (const [k, v] of Object.entries(m)) { acc[k] = (acc[k] || 0) + (Number(v) || 0); any += Number(v) || 0; }
      if (any <= 0) empty++;
    }
    for (const k of Object.keys(acc)) acc[k] /= maps.length;
    absent = empty / maps.length;
  } else if (room?.upgraders) {
    acc = { ...room.upgraders };
  } else {
    return null;
  }
  const total = Object.values(acc).reduce((s, v) => s + v, 0);
  const keys = [...ACTS.map((a) => a.key), ...Object.keys(acc).filter((k) => !ACT[k])];
  const shares = keys
    .map((k) => ({ key: k, label: actLabel(k), short: ACT[k]?.short || k, cls: ACT[k]?.cls || 'bg-slate-300', value: acc[k] || 0 }))
    .filter((x) => x.value > 0)
    .map((x) => ({ ...x, share: total > 0 ? x.value / total : 0 }));
  const lost = shares.filter((x) => x.key !== 'upgrade').sort((a, b) => b.share - a.share)[0] || null;
  return {
    upgraders: total,
    upgradeShare: total > 0 ? (acc.upgrade || 0) / total : null,
    absent,
    shares,
    lost: lost ? { key: lost.key, label: lost.label, share: lost.share } : null,
    points: maps.length,
  };
}

/** The share of the room's spawn-ticks spent spawning over the range, else the frame's. */
export function spawnBusy(room, series) {
  const vals = (series || []).map((p) => p.spawn_busy).filter((v) => v !== null && v !== undefined && Number.isFinite(Number(v)));
  if (vals.length) return vals.reduce((s, v) => s + Number(v), 0) / vals.length;
  return room?.spawnBusy ?? null;
}

// Spawns busier than this cannot keep up: a creep that dies waits for one.
export const SPAWN_BUSY_HIGH = 0.85;

/** Why a room's upgrading stops, in a few words, or null when it cannot say. */
export function gapCause(room, series) {
  const t = upgraderTime(room, series);
  if (!t) return null;
  const bits = [];
  if (t.absent !== null && t.absent >= 0.05) bits.push(`no upgrader ${Math.round(t.absent * 100)}% of the time`);
  if (t.lost && t.lost.share >= 0.05) bits.push(`${t.lost.label.toLowerCase()} ${Math.round(t.lost.share * 100)}% of upgrader time`);
  const busy = spawnBusy(room, series);
  if (busy !== null && busy >= SPAWN_BUSY_HIGH && t.absent >= 0.05) bits.push(`spawns ${Math.round(busy * 100)}% busy`);
  return bits.length ? bits.join(', ') : null;
}
