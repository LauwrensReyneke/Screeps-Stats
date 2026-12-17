// When things happen at the present rate: the bucket empties, credits reach
// their reserve, GCL levels, rebuilds finish, a room runs dry. Each forecast
// says how sure it is, from how straight the line it rides on has been.

import { currentEta, etaTrend, progressEta, storedEnergy, creditBurn, STARVED_BELOW, CREDIT_FLOOR } from './derive.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Least-squares line through [t, v] points: slope per ms and how well it fits (r²). */
export function trend(points) {
  const pts = points.filter(([t, v]) => Number.isFinite(t) && Number.isFinite(v));
  const n = pts.length;
  if (n < 3) return null;
  const mt = pts.reduce((s, [t]) => s + t, 0) / n;
  const mv = pts.reduce((s, [, v]) => s + v, 0) / n;
  let sxy = 0; let sxx = 0; let syy = 0;
  for (const [t, v] of pts) { sxy += (t - mt) * (v - mv); sxx += (t - mt) ** 2; syy += (v - mv) ** 2; }
  if (!sxx) return null;
  const slope = sxy / sxx;
  const r2 = syy ? (sxy * sxy) / (sxx * syy) : 1;
  return { slope, r2, n, span: pts.at(-1)[0] - pts[0][0] };
}

const confidenceOf = (t) => (!t || t.n < 8 || t.span < HOUR ? 'low' : t.r2 >= 0.7 ? 'high' : t.r2 >= 0.35 ? 'medium' : 'low');

/**
 * @returns {{ key, label, inMs, at, text, detail, confidence, status, area, room? }[]} soonest first
 */
export function forecasts({ data, history = [], roomSeries = {}, migration = null, now = Date.now() }) {
  const out = [];
  if (!data) return out;
  const push = (f) => out.push({ status: 'neutral', ...f, at: now + f.inMs });

  // Bucket: empty while CPU runs over the limit, or full again. Fitted to the
  // last 90 minutes only: it swings with pixels and spikes, and a line through
  // a whole day said "full in a week" while it was emptying.
  const recent = history.filter((r) => Number(r.ts) >= now - 90 * 60_000);
  const bt = trend(recent.map((r) => [Number(r.ts), Number(r.cpu_bucket)]));
  const bucket = Number(data.cpu?.bucket) || 0;
  if (bt && bt.slope < 0 && bucket > 0) {
    const inMs = bucket / -bt.slope;
    if (inMs < 7 * DAY) {
      push({
        key: 'bucket', area: 'systems', label: 'Bucket empty', inMs, confidence: confidenceOf(bt),
        status: inMs < 6 * HOUR ? 'critical' : inMs < DAY ? 'warning' : 'neutral',
        detail: `falling ${Math.round(-bt.slope * HOUR)} an hour from ${bucket}; empty, CPU over the limit is skipped ticks`,
      });
    }
  } else if (bt && bt.slope > 0 && bucket < 10000 && (10000 - bucket) / bt.slope < DAY && confidenceOf(bt) !== 'low') {
    push({ key: 'bucketFull', area: 'systems', label: 'Bucket full', inMs: (10000 - bucket) / bt.slope, confidence: confidenceOf(bt), status: 'good',
      detail: `rising ${Math.round(bt.slope * HOUR)} an hour` });
  }

  // Credits: the reserve the bot will not buy below.
  const reserve = data.global?.strategy?.values?.creditReserve ?? CREDIT_FLOOR;
  // The rate is the credits alert's (derive.js creditBurn), so the two agree;
  // the fitted line only says how steady it has been.
  const ct = trend(history.filter((r) => Number(r.credits) > 0).map((r) => [Number(r.ts), Number(r.credits)]));
  const burn = creditBurn(history);
  const credits = Number(data.global?.credits) || 0;
  if (burn && burn.perDay < 0 && credits > reserve) {
    const inMs = ((credits - reserve) / -burn.perDay) * DAY;
    if (inMs < 90 * DAY) {
      push({
        key: 'credits', area: 'economy', label: `Credits at the ${Math.round(reserve / 1e6)}M reserve`, inMs, confidence: confidenceOf(ct),
        status: inMs < 3 * DAY ? 'critical' : inMs < 7 * DAY ? 'warning' : 'neutral',
        detail: `falling ${(-burn.perDay / 1e6).toFixed(1)}M a day; then nothing more is bought`,
      });
    }
  }

  // GCL: the next level, and how far that date moved across the range.
  const keys = { progress: 'gcl_progress', total: 'gcl_progress_total', level: 'gcl_level' };
  const gh = history.filter((r) => r.gcl_progress_total > 0);
  const eta = currentEta(gh, keys);
  if (eta?.msLeft) {
    const tr = etaTrend(gh, keys).eta;
    const moved = tr.length > 2 ? tr.at(-1)[1] - tr[0][1] : null;
    push({
      key: 'gcl', area: 'growth', label: `GCL ${(data.global?.gcl?.level || 0) + 1}`, inMs: eta.msLeft,
      confidence: tr.length >= 10 ? 'high' : tr.length >= 4 ? 'medium' : 'low',
      status: moved !== null && moved > 1 ? 'warning' : 'neutral',
      moved: moved !== null && Math.abs(moved) >= 0.5 ? moved : null,
      detail: moved !== null && Math.abs(moved) >= 0.5
        ? `${Math.abs(moved).toFixed(1)} days ${moved > 0 ? 'later' : 'sooner'} than at the start of the range`
        : 'steady across the range',
    });
  }

  // Rebuilds in progress.
  for (const r of migration?.rooms || []) {
    if (r.etaMs) push({ key: `rebuild-${r.name}`, area: 'layout', room: r.name, label: `${r.name} rebuild done`, inMs: r.etaMs, confidence: r.perHour ? 'medium' : 'low',
      detail: `${r.moving} structures left at ${r.perHour.toFixed(1)} an hour` });
  }

  // The next room to level, and rooms whose bank runs dry within a day.
  let nextRcl = null;
  for (const room of (data.rooms || []).filter((x) => x.owned)) {
    const s = roomSeries[room.name] || [];
    if (room.rcl < 8) {
      const e = progressEta(s, { progress: 'controller_progress', total: 'controller_progress_total', level: 'rcl' });
      if (e?.msLeft && (!nextRcl || e.msLeft < nextRcl.inMs)) {
        nextRcl = { key: `rcl-${room.name}`, area: 'rooms', room: room.name, label: `${room.name} RCL ${room.rcl + 1}`, inMs: e.msLeft, confidence: s.length >= 10 ? 'medium' : 'low', detail: 'the soonest level-up' };
      }
    }
    // A room falling toward starved (STARVED_BELOW) while already under its
    // bank target: the budget has cut its upgrading and it still falls, so
    // spawning and upkeep outrun its income.
    const st = trend(s.map((p) => [Number(p.ts), (p.storage_energy || 0) + (p.terminal_energy || 0)]));
    const bank = storedEnergy(room);
    const target = room.budget?.target || data.global?.strategy?.values?.bankTarget || 10000;
    if (st && st.slope < 0 && bank > STARVED_BELOW && bank < target && room.rcl >= 4 && confidenceOf(st) !== 'low') {
      const inMs = (bank - STARVED_BELOW) / -st.slope;
      if (inMs < 12 * HOUR) {
        push({ key: `dry-${room.name}`, area: 'rooms', room: room.name, label: `${room.name} starved`, inMs, confidence: confidenceOf(st),
          status: inMs < 3 * HOUR ? 'critical' : 'warning',
          detail: `${Math.round(bank / 1000)}K, under its ${Math.round(target / 1000)}K target and falling ${Math.round(-st.slope * HOUR)} an hour` });
      }
    }
  }
  if (nextRcl) push(nextRcl);

  return out.sort((a, b) => a.inMs - b.inMs);
}
