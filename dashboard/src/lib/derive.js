// Derived metrics: rates, ETAs and alerts. Pure functions over API data.

import { gapCause } from './activity.js';

// Ticks to downgrade at a full timer, per RCL (game constant CONTROLLER_DOWNGRADE).
export const CONTROLLER_DOWNGRADE = { 1: 20000, 2: 10000, 3: 20000, 4: 40000, 5: 80000, 6: 120000, 7: 150000, 8: 200000 };

/** Milliseconds per game tick, estimated from a series with ts and tick. */
export function msPerTick(rows) {
  const pts = (rows || []).filter((r) => Number(r.tick) > 0);
  if (pts.length < 2) return null;
  const a = pts[0];
  const b = pts[pts.length - 1];
  const dt = Number(b.ts) - Number(a.ts);
  const dTick = Number(b.tick) - Number(a.tick);
  return dTick > 0 && dt > 0 ? dt / dTick : null;
}

/**
 * Progress rate and time to completion, using only the points since the last
 * level change (progress resets on level-up).
 *
 * @returns {{perTick: number, ticksLeft: number, msLeft: number}|null}
 */
export function progressEta(rows, { progress, total, level }) {
  const pts = (rows || []).filter((r) => Number(r.tick) > 0);
  if (pts.length < 2) return null;
  const currentLevel = pts[pts.length - 1][level];
  const same = pts.filter((r) => r[level] === currentLevel);
  if (same.length < 2) return null;

  const a = same[0];
  const b = same[same.length - 1];
  const dTick = Number(b.tick) - Number(a.tick);
  const gained = Number(b[progress]) - Number(a[progress]);
  const remaining = Number(b[total]) - Number(b[progress]);
  if (dTick <= 0 || gained <= 0 || !(remaining > 0)) return null;

  const perTick = gained / dTick;
  const ticksLeft = remaining / perTick;
  const tickMs = msPerTick(same) || msPerTick(pts);
  return { perTick, ticksLeft, msLeft: tickMs ? ticksLeft * tickMs : null };
}

// An owned room at RCL4+ (it has storage) with almost nothing banked.
export const STARVED_BELOW = 5000;

export function isStarved(room) {
  // Not a bootstrapping room: it has no storage to hold anything yet.
  return !!room.owned && room.rcl >= 4 && room.policy !== 'bootstrap' && storedEnergy(room) < STARVED_BELOW;
}

// Average energy per tower below which towers can't hold off an attack.
export const TOWERS_READY = 500;

/** Average energy per tower, or null for a room with none (or no data). */
export function towerFill(room) {
  return room.towerCount > 0 ? room.towerEnergy / room.towerCount : null;
}

export function towersLow(room) {
  const f = towerFill(room);
  return !!room.owned && f !== null && f < TOWERS_READY;
}

// ── Banks and the RCL8 cap: one definition each ─────────────────────────────
// Every panel, the drawer, the forecasts and /api/summary read these, so a
// room's bank and whether it upgrades at the cap mean the same everywhere.

// What an RCL8 controller takes a tick (game constant).
export const RCL8_CAP = 15;
// A held rate of 14 or more counts as at the cap: one upgrader being replaced
// costs about a point, and that is not a room to look at.
export const AT_CAP_MIN = 14;
// A budget allowance within half a point of the cap allows it.
export const BUDGET_CAP_SLACK = 0.5;
// lib.economy: the terminal keeps this much for the market.
export const TERMINAL_RESERVE = 5000;
// lib.budget BANK_TARGET (ECO-30), the default; a room reports the one it
// plans to (the bankTarget setting moves it).
export const BANK_TARGET = 10000;

const n0 = (v) => Number(v) || 0;

/**
 * Storage plus terminal energy: the bank. Reads a live room (storageEnergy)
 * or a history point (storage_energy).
 */
export function bankOf(p) {
  if (!p) return 0;
  return n0(p.storageEnergy ?? p.storage_energy) + n0(p.terminalEnergy ?? p.terminal_energy);
}

/** The bank a room can spend: storage plus the terminal over its market reserve. */
export function usableBank(p) {
  if (!p) return 0;
  return n0(p.storageEnergy ?? p.storage_energy) + Math.max(0, n0(p.terminalEnergy ?? p.terminal_energy) - TERMINAL_RESERVE);
}

/** The bank target a room plans to (its budget's), else the default. */
export const bankTargetOf = (room) => Number(room?.budget?.target) || BANK_TARGET;

/** The bank's change over a room's series (last point against first), or null. */
export function bankDelta(series) {
  if (!series || series.length < 2) return null;
  return bankOf(series.at(-1)) - bankOf(series[0]);
}

/** Is a held upgrade rate at the RCL8 cap? */
export const atCap = (rate) => Number(rate) >= AT_CAP_MIN;

/** An RCL8 room whose budget holds upgrading under the cap (planned, not a fault). */
export const budgetUnderCap = (room) => !!room?.owned && room.rcl >= 8 && !!room.budget
  && Number(room.budget.allowance) < RCL8_CAP - BUDGET_CAP_SLACK;

/** An RCL8 room upgrading under the cap over its recent history (whatever the cause). */
export function upgradingUnderCap(room, series) {
  if (!room?.owned || room.rcl < 8) return false;
  return !atCap(upgradeStats(room, series).recent);
}

/** Storage plus terminal energy of a live room (the bank). */
export function storedEnergy(room) {
  return bankOf(room);
}

/**
 * Everything worth a human's attention right now, most severe first.
 * room: opens that room's drawer; view: where to look otherwise.
 * @returns {{level: 'critical'|'warning'|'info', title: string, detail: string, room?: string, view?: string}[]}
 */
export function buildAlerts({ data, history }) {
  const alerts = [];
  if (!data) return alerts;
  const rooms = data.rooms || [];

  // What the bot's watchdog has found (ECO-31): conditions that held past
  // their grace. Hauling ones already hold an extra lorry for the room.
  const WATCHDOG_TITLE = {
    'ground-energy': 'energy on the ground',
    'storage-link-backed-up': 'storage link backed up',
    'container-full': 'source container full',
    'spawn-energy-low': 'spawn energy not refilled',
    'bank-falling': 'bank falling',
    'no-upgrader': 'no upgrader',
    'labs-idle': 'labs idle',
    'gcl-rate': 'GCL rate down',
  };
  for (const f of data.global?.watchdog || []) {
    alerts.push({
      level: f.code === 'bank-falling' || f.code === 'no-upgrader' || f.code === 'gcl-rate' ? 'critical' : 'warning',
      title: f.room === 'colony' ? (WATCHDOG_TITLE[f.code] || f.code).replace(/^./, (c) => c.toUpperCase())
        : `${f.room} ${WATCHDOG_TITLE[f.code] || f.code}`,
      detail: `${f.detail} · for ${Number(f.ticks).toLocaleString('en')} ticks (watchdog)`,
      room: f.room === 'colony' ? undefined : f.room,
      view: f.code === 'gcl-rate' || f.code === 'labs-idle' || f.code === 'no-upgrader' ? 'growth' : 'economy',
    });
  }

  for (const room of rooms) {
    if (!room.owned) continue;
    for (const reason of room.distress || []) {
      alerts.push({ level: 'critical', title: `${room.name} distressed`, detail: reason, room: room.name });
    }
    const full = CONTROLLER_DOWNGRADE[room.rcl];
    if (full && room.ticksToDowngrade && room.ticksToDowngrade < full * 0.5 &&
        !(room.distress || []).some((d) => /downgrad/.test(d))) {
      alerts.push({ level: 'critical', title: `${room.name} controller decaying`,
        detail: `${room.ticksToDowngrade.toLocaleString('en')} ticks to downgrade`, room: room.name });
    }
    if (room.hostileOffence > 0) {
      alerts.push({ level: 'critical', title: `${room.name} under attack`,
        detail: `${room.hostiles} hostiles, ${room.hostileOffence} offence`, room: room.name });
    }
    if (towersLow(room)) {
      const attacked = room.hostiles > 0;
      alerts.push({
        level: attacked ? 'critical' : 'warning',
        title: `${room.name} towers ${attacked ? 'empty under attack' : 'not ready'}`,
        detail: `${Math.round(towerFill(room))} energy per tower (${room.towerCount} towers)${attacked ? ' — hostiles present' : ''}`,
        room: room.name,
      });
    }
    if (room.safeMode > 0) {
      alerts.push({ level: 'info', title: `${room.name} in safe mode`, detail: `${room.safeMode.toLocaleString('en')} ticks left`, room: room.name });
    }
    if (isStarved(room)) {
      alerts.push({ level: 'warning', title: `${room.name} starved`,
        detail: `${Math.round(storedEnergy(room)).toLocaleString('en')} energy in storage and terminal`, room: room.name });
    }
  }

  for (const room of rooms) {
    if (room.owned || !(room.hostiles > 0)) continue;
    alerts.push({ level: 'warning', title: `Hostiles in ${room.name}`, detail: `${room.hostiles} hostile creeps (remote or transit room)`, room: room.name });
  }

  const rows = history || [];
  if (rows.length >= 5) {
    const cpu = trueCpu(rows);
    const avg = cpu ? cpu.value : 0;
    const limit = Number(rows[rows.length - 1].cpu_limit) || Number(data.cpu?.limit) || 0;
    // The target is where remote creeps stop spawning (18 since 2026-12-14);
    // between the pixel gate and it is CPU spent on purpose.
    const target = Number(data.cpu?.gates?.remoteSpawn) || limit * 0.9;
    if (limit && avg > limit) {
      alerts.push({ level: 'critical', title: 'CPU over limit', detail: `averaging ${avg.toFixed(1)} of ${limit} — the bucket is draining`, view: 'systems' });
    } else if (limit && avg > target) {
      alerts.push({ level: 'warning', title: 'CPU over target', detail: `averaging ${avg.toFixed(1)}, target ${target} — remote creeps stop spawning above it`, view: 'systems' });
    }
  }

  alerts.push(...economyAlerts({ data, history: rows }));

  const order = { critical: 0, warning: 1, info: 2 };
  return alerts.sort((a, b) => order[a.level] - order[b.level]);
}

/**
 * Time to the next level over the range, from a rolling progress rate: one
 * point per history row, each using the rate across the preceding window.
 * Rows from before the last level-up are skipped (progress resets).
 *
 * @returns {{eta: [number, number][], perHour: [number, number][]}} days and points/hour
 */
export function etaTrend(rows, { progress, total, level }) {
  const pts = (rows || []).filter((r) => Number(r.tick) > 0 && Number(r[total]) > 0);
  if (pts.length < 3) return { eta: [], perHour: [] };
  const current = pts[pts.length - 1][level];
  const same = pts.filter((r) => r[level] === current);
  const tickMs = msPerTick(same) || msPerTick(pts);
  if (!tickMs || same.length < 3) return { eta: [], perHour: [] };

  // A window of about a fifth of the range: GCL progress arrives in uneven
  // steps (upgraders are replaced, boosts land, stats ticks are sampled), and
  // a short window turned that into ±2-day swings on an hour's range. A
  // fifth still shows a real change within the range.
  const k = Math.max(3, Math.ceil(same.length / 5));
  const eta = [];
  const perHour = [];
  for (let i = k; i < same.length; i++) {
    const a = same[i - k];
    const b = same[i];
    const dTick = Number(b.tick) - Number(a.tick);
    const gained = Number(b[progress]) - Number(a[progress]);
    if (dTick <= 0 || gained <= 0) continue;
    const rate = gained / dTick;
    const left = Number(b[total]) - Number(b[progress]);
    eta.push([Number(b.ts), +((left / rate) * tickMs / 86_400_000).toFixed(2)]);
    perHour.push([Number(b.ts), Math.round(rate * (3_600_000 / tickMs))]);
  }
  return { eta, perHour };
}

/**
 * The ETA as of now: the latest point of the rolling trend (the rate over the
 * last fifth of the range), falling back to the whole-range rate. The range
 * average lags: on a 24h range it still carried yesterday's slower rate
 * (27 days against ~22 now).
 *
 * @returns {{msLeft: number, perHour: number|null, ticksLeft: number|null}|null}
 */
export function currentEta(rows, keys) {
  const t = etaTrend(rows, keys);
  if (t.eta.length) {
    const days = t.eta.at(-1)[1];
    const perHour = t.perHour.at(-1)?.[1] ?? null;
    const tickMs = msPerTick(rows);
    const msLeft = days * 86_400_000;
    return { msLeft, perHour, ticksLeft: tickMs ? msLeft / tickMs : null };
  }
  const e = progressEta(rows, keys);
  if (!e) return null;
  const tickMs = msPerTick(rows);
  return { msLeft: e.msLeft, perHour: tickMs ? e.perTick * (3_600_000 / tickMs) : null, ticksLeft: e.ticksLeft };
}

// ─── CPU, credits and what limits GCL (2026-12-14) ───────────────────────────

const BUCKET_CAP = 10000;
const PIXEL_COST = 10000;
// The bot buys chain minerals down to this reserve (ECO-25, 2026-12-14; was
// 20M). Energy is only bought above 150M credits.
export const CREDIT_FLOOR = 1_000_000;

/**
 * Average CPU over the range as the game charges it.
 *
 * From the bucket: limit - Δbucket/Δticks, adding a pixel's 10,000 back for
 * each one generated. That counts everything, including the end-of-tick
 * Memory and segment writes that the bot's own 100-tick average (metrics.cpuAvg)
 * never sees: 17.3 from the bucket against 15.9 from the bot over one hour
 * (2026-12-14). Pairs sitting at the bucket cap are skipped: a full bucket
 * throws unused CPU away, so its change says nothing. The bot's average, then
 * sampled ticks, only when the bucket cannot be read.
 *
 * @returns {{value: number, source: 'bucket'|'bot'|'sampled'}|null}
 */
export function trueCpu(rows) {
  const list = rows || [];
  const pts = list.filter((r) => Number(r.tick) > 0 && Number.isFinite(Number(r.bucket_last)));
  let ticks = 0;
  let used = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const dt = Number(b.tick) - Number(a.tick);
    if (dt <= 0) continue;
    if (a.bucket_last >= BUCKET_CAP - 50 && b.bucket_last >= BUCKET_CAP - 50) continue;
    const limit = Number(b.cpu_limit) || 20;
    const px = Number.isFinite(Number(a.pixels)) && Number.isFinite(Number(b.pixels)) ? Math.max(0, b.pixels - a.pixels) : 0;
    used += dt * limit - (b.bucket_last - a.bucket_last) - px * PIXEL_COST;
    ticks += dt;
  }
  if (ticks >= 100) return { value: used / ticks, source: 'bucket' };
  const withAvg = list.filter((r) => Number.isFinite(r.metrics?.cpuAvg));
  if (withAvg.length) return { value: withAvg.reduce((s, r) => s + r.metrics.cpuAvg, 0) / withAvg.length, source: 'bot' };
  if (!list.length) return null;
  return { value: list.reduce((s, r) => s + (Number(r.cpu_used) || 0), 0) / list.length, source: 'sampled' };
}

/**
 * Credits spent per day over the range, and days until the buying floor.
 * @returns {{perDay: number, daysToFloor: number|null}|null}
 */
export function creditBurn(rows) {
  const pts = (rows || []).filter((r) => Number.isFinite(Number(r.credits)) && Number(r.credits) > 0);
  if (pts.length < 2) return null;
  const a = pts[0];
  const b = pts[pts.length - 1];
  const days = (Number(b.ts) - Number(a.ts)) / 86_400_000;
  if (days < 1 / 24) return null;
  const perDay = (Number(b.credits) - Number(a.credits)) / days;
  const above = Number(b.credits) - CREDIT_FLOOR;
  return { perDay, daysToFloor: perDay < 0 && above > 0 ? above / -perDay : null };
}

// Progress per WORK per tick a GH2O boost adds (+80%); GH adds 0.5.
const BOOST_GAIN = 0.8;

function limitingMineral(chem) {
  const m = /^no (\w+) under (\d+)/.exec(chem?.buyStatus || '');
  return m ? { resource: m[1], price: Number(m[2]) } : null;
}

/**
 * What holds the GCL rate back now, biggest first, each with a rough
 * progress-per-tick at stake. Built from the live frame only.
 *
 * @returns {{key: string, title: string, detail: string, stake: number, tone: string}[]}
 */
export function limitingFactors(data) {
  const out = [];
  if (!data) return out;
  const owned = (data.rooms || []).filter((r) => r.owned);
  const chem = data.global?.chem || null;

  // Boosts: unboosted upgrader WORK, and why the chain is not covering it.
  const work = owned.reduce((n, r) => n + (r.upgradeWork || 0), 0);
  const boosted = owned.reduce((n, r) => n + (r.boostedWork || 0), 0);
  if (work > 0) {
    const share = boosted / work;
    let why = '';
    if (chem) {
      const lim = limitingMineral(chem);
      const stock = chem.stock || {};
      if (!chem.step) {
        why = chem.labs?.blocker ? `chain idle: ${chem.labs.blocker}` : 'chain idle';
        if (lim) why += ` · no ${lim.resource} for sale under ${lim.price} (${Math.round(stock[lim.resource] || 0)} left)`;
      } else {
        why = `hub making ${chem.step}`;
      }
      if (chem.roomsShort > 0 && !chem.shipping) why += ` · ${chem.roomsShort} room${chem.roomsShort === 1 ? '' : 's'} waiting for a shipment`;
      const b = (stock.GH2O || 0) + (stock.GH || 0);
      why += ` · ${Math.round(b).toLocaleString('en')} GH2O+GH in stock`;
    }
    out.push({
      key: 'boosts',
      title: `Boosts: ${boosted} of ${work} upgrader WORK boosted (${Math.round(share * 100)}%)`,
      detail: why,
      stake: (work - boosted) * BOOST_GAIN,
      tone: share < 0.25 ? 'rose' : share < 0.5 ? 'amber' : 'emerald',
    });
  }

  // Energy: what each RCL8 room's budget allows (bot lib.budget, ECO-30)
  // against the 15 a tick its controller takes.
  if (owned.length) {
    const budgets = owned.filter((r) => r.budget);
    const under = budgets.filter(budgetUnderCap)
      .sort((a, b) => a.budget.allowance - b.budget.allowance);
    const stake = under.reduce((n, r) => n + (RCL8_CAP - r.budget.allowance), 0);
    const allowed = budgets.reduce((n, r) => n + (Number(r.budget.allowance) || 0), 0);
    const total = data.global?.energy?.total;
    const flow = total ? ` · stores ${total.banked >= 0 ? '+' : ''}${(total.banked || 0).toFixed(0)}/tick, spawning ${(total.spawn || 0).toFixed(0)} of ${(total.in || 0).toFixed(0)} in` : '';
    out.push({
      key: 'energy',
      title: under.length
        ? `Energy: ${under.length} RCL8 room${under.length === 1 ? '' : 's'} under the 15 cap (${under.slice(0, 4).map((r) => r.name).join(', ')}${under.length > 4 ? ', …' : ''})`
        : 'Energy: every RCL8 room at the cap',
      detail: budgets.length ? `budgets allow ${allowed.toFixed(0)}/tick in all${flow}` : `no budgets reported yet${flow}`,
      stake,
      tone: stake >= 30 ? 'rose' : stake >= 10 ? 'amber' : 'emerald',
    });
  }

  // CPU: the gates that decide whether remote mining may grow.
  const avg = data.cpu?.avg;
  const gates = data.cpu?.gates;
  const addLine = gates?.remoteAddNow ?? gates?.remoteAdd;
  if (Number.isFinite(avg) && addLine) {
    const remote = Object.values(data.global?.remote || {});
    const active = remote.filter((o) => o.active).length;
    const blocked = avg >= addLine;
    const raised = gates.remoteAddNow && gates.remoteAddNow > gates.remoteAdd ? ' (raised: bucket full)' : '';
    out.push({
      key: 'cpu',
      title: blocked ? `CPU: ${avg.toFixed(1)} — no new remote mining (starts under ${addLine}${raised})` : `CPU: ${avg.toFixed(1)} — room for remote mining (under ${addLine}${raised})`,
      detail: `${active} remote operation${active === 1 ? '' : 's'} running · pixels only under ${gates.pixels}`,
      // A remote source is ~10 energy a tick at home.
      stake: blocked ? 10 : 0,
      tone: avg >= (data.cpu?.limit || 20) ? 'rose' : blocked ? 'amber' : 'emerald',
    });
  }

  return out.sort((a, b) => b.stake - a.stake);
}

/** Alerts for the chain, remote mining and credits (see limitingFactors). */
export function economyAlerts({ data, history }) {
  const alerts = [];
  if (!data) return alerts;
  const chem = data.global?.chem;
  if (chem) {
    const idleFor = !chem.step && chem.stepSince && data.tick ? data.tick - chem.stepSince : 0;
    if (idleFor > 300) {
      const lim = limitingMineral(chem);
      alerts.push({
        level: 'warning',
        title: `Boost chain idle for ${idleFor.toLocaleString('en')} ticks`,
        detail: [chem.labs?.blocker, lim ? `no ${lim.resource} for sale under ${lim.price}` : null].filter(Boolean).join(' · '),
        view: 'growth',
      });
    }
    if (chem.roomsShort > 0 && !chem.shipping && !chem.step) {
      const h = chem.hubStock || {};
      alerts.push({
        level: 'warning',
        title: `${chem.roomsShort} boost room${chem.roomsShort === 1 ? '' : 's'} waiting, nothing to ship`,
        detail: `hub holds GH2O ${Math.round(h.GH2O || 0)}, GH ${Math.round(h.GH || 0)} (ships from 300)`,
        view: 'growth',
      });
    }
  }
  for (const [name, o] of Object.entries(data.global?.remote || {})) {
    if (o.active && o.judged && o.epc !== null && o.epc < 30) {
      alerts.push({ level: 'warning', title: `Remote ${name} returns ${o.epc} energy/CPU`, detail: `under 30: it will be paused (home ${o.home})`, view: 'economy' });
    } else if (!o.active && o.pausedFor > 0) {
      alerts.push({ level: 'info', title: `Remote ${name} paused`, detail: `${o.pausedFor.toLocaleString('en')} ticks left · ${o.strikes} failed window${o.strikes === 1 ? '' : 's'} in a row`, view: 'economy' });
    }
  }
  const burn = creditBurn(history);
  if (burn && burn.daysToFloor !== null && burn.daysToFloor < 7) {
    alerts.push({
      level: 'warning',
      title: `Credits reach the 1M reserve in ~${burn.daysToFloor.toFixed(1)} days`,
      detail: `${Math.round(burn.perDay / 1e5) / 10}M a day over the range; below the 1M reserve the bot stops buying chain minerals`,
      view: 'economy',
    });
  }
  return alerts;
}

// ─── Upgrading: the rate a room holds, and the gaps in it (2026-12-17) ────────

const RECENT_POINTS = 5;
// The rate a room holds: its median over the last hour of history.
const RECENT_MS = 3_600_000;
// Gaps need this much history to mean anything.
const GAP_MIN_POINTS = 30;
// A point under this share of the room's usual rate counts as stopped.
const GAP_SHARE = 0.3;
// Gaps in at least this share of the range raise a warning.
export const GAP_WARN = 0.15;

const median = (v) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };

/**
 * A room's upgrading from its history, not the frame alone. The frame's
 * upgradePerTick covers the last 20 ticks, so one replaced upgrader reads as
 * 0 (W57S27 showed 0/15 while it ran 11-15 most of three hours).
 *
 * @returns {{ recent: number, usual: number|null, gapShare: number|null, gaps: number, points: number }}
 *   recent: the median over the last hour (the frame's value with no history);
 *   usual: the median over the range; gapShare: the share of points under 30% of usual.
 */
export function upgradeStats(room, series) {
  const pts = (series || []).filter((p) => Number.isFinite(Number(p.upgrade_per_tick)));
  const v = pts.map((p) => Number(p.upgrade_per_tick));
  const frame = Number(room?.upgradePerTick) || 0;
  if (v.length < RECENT_POINTS) return { recent: frame, usual: null, gapShare: null, gaps: 0, points: v.length };
  const usual = median(v);
  const lastTs = Number(pts.at(-1).ts);
  const hour = pts.filter((p) => Number(p.ts) >= lastTs - RECENT_MS).map((p) => Number(p.upgrade_per_tick));
  const recent = median(hour.length >= RECENT_POINTS ? hour : v.slice(-RECENT_POINTS));
  // A room that barely upgrades has no gaps to speak of, and a short history
  // has too few points to tell a gap from noise.
  if (!(usual >= 3) || v.length < GAP_MIN_POINTS) return { recent, usual, gapShare: null, gaps: 0, points: v.length };
  const gaps = v.filter((x) => x < usual * GAP_SHARE).length;
  return { recent, usual, gapShare: gaps / v.length, gaps, points: v.length };
}

/**
 * Rooms whose upgrading keeps stopping although nothing asks it to: the
 * budget allows its usual rate (lib.budget, not the cause) and no rebuild is
 * running. Left, the likely cause is an upgrader not replaced in time. A
 * starved room's budget cuts upgrading on purpose (W59S24, 2026-12-17), and a
 * rebuilding room spends elsewhere: neither is flagged.
 */
export function upgradeGapAlerts(rooms, roomSeries) {
  const out = [];
  for (const room of rooms || []) {
    if (!room.owned) continue;
    const u = upgradeStats(room, roomSeries?.[room.name]);
    if (u.gapShare === null || u.gapShare < GAP_WARN) continue;
    const allowance = room.budget ? Number(room.budget.allowance) : null;
    if (allowance !== null && allowance < u.usual * 0.8) continue;
    if (['staging', 'deconstructing', 'rebuilding'].includes(room.layout?.stage)) continue;
    out.push({
      level: 'warning', room: room.name, view: 'rooms',
      title: `${room.name} upgrading keeps stopping`,
      detail: `near 0 in ${u.gaps} of ${u.points} points (${Math.round(u.gapShare * 100)}%), usually ${u.usual.toFixed(0)}/t${allowance !== null ? `, budget allows ${allowance.toFixed(0)}` : ''}: ${gapCause(room, roomSeries?.[room.name]) || 'an upgrader not replaced in time?'}`,
    });
  }
  return out;
}
