// This week against the last (GET /api/history?scope=compare): each headline
// figure, its change, and whether that change is good. Shared by the
// dashboard and /api/summary.

const ROWS = [
  { key: 'gclPerTick', label: 'GCL a tick', upGood: true, fmt: (v) => v.toFixed(1) },
  { key: 'upgradePerTick', label: 'Upgrading a tick', upGood: true, fmt: (v) => v.toFixed(1) },
  { key: 'energy_harvest', label: 'Harvest a tick', upGood: true, fmt: (v) => v.toFixed(0) },
  { key: 'creditsPerDay', label: 'Credits a day', upGood: true, money: true, signed: true },
  { key: 'cpu', label: 'CPU', upGood: false, fmt: (v) => v.toFixed(1) },
  { key: 'bucket', label: 'Bucket', upGood: true, money: true },
  { key: 'bank', label: 'Banked energy', upGood: true, money: true },
  { key: 'creeps', label: 'Creeps', upGood: null, fmt: (v) => v.toFixed(0) },
  { key: 'ownedRooms', label: 'Rooms', upGood: true, fmt: (v) => String(Math.round(v)) },
  { key: 'spawnBusy', label: 'Spawns busy', upGood: null, share: true },
  { key: 'upgraderBusy', label: 'Upgrader time upgrading', upGood: true, share: true },
];

const compact = (n) => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
const signed = (n, f) => `${n >= 0 ? '+' : '−'}${f(Math.abs(n))}`;

// A change smaller than this share of last week's figure is noise.
const MOVE = 0.05;
// Below this share of a week recorded, a window's figures are a sample.
export const THIN = 0.2;

/**
 * @returns {null | { rows: {key,label,cur,prev,text,prevText,delta,deltaText,pct,status}[], coverage: {cur, prev}, days }}
 */
export function compareRows(cmp) {
  if (!cmp?.cur || !cmp?.prev) return null;
  const rows = [];
  for (const def of ROWS) {
    const cur = cmp.cur[def.key];
    const prev = cmp.prev[def.key];
    if (!Number.isFinite(cur)) continue;
    const fmt = def.money ? compact : def.share ? (v) => `${Math.round(v * 100)}%` : def.fmt;
    const show = (v) => (def.signed ? signed(v, fmt) : fmt(v));
    const has = Number.isFinite(prev);
    const delta = has ? cur - prev : null;
    const pct = has && prev !== 0 ? delta / Math.abs(prev) : null;
    let status = 'neutral';
    if (has && def.upGood !== null && Math.abs(def.share ? delta : (pct ?? 0)) >= MOVE) status = (delta > 0) === def.upGood ? 'good' : 'warning';
    let deltaText = '';
    if (has) {
      if (def.share) deltaText = `${delta >= 0 ? '+' : '−'}${Math.abs(Math.round(delta * 100))} pts`;
      else if (pct !== null && Math.abs(pct) < 10) deltaText = `${pct >= 0 ? '+' : '−'}${Math.abs(Math.round(pct * 100))}%`;
      else deltaText = signed(delta, fmt);
    }
    rows.push({ key: def.key, label: def.label, cur, prev: has ? prev : null, text: show(cur), prevText: has ? show(prev) : '—', delta, pct, deltaText, status });
  }
  return { rows, coverage: { cur: cmp.cur.coverage || 0, prev: cmp.prev.coverage || 0 }, days: Math.round((cmp.span || 0) / 86_400_000) };
}
