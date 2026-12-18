// The colony in one object, for an agent deciding what to do (GET /api/summary).
// Built from the same functions as the dashboard, so the two always agree:
// derive.js (alerts, ETAs, CPU, credits, limits), health.js (room states),
// status.js (OK / Watch / Act), waste.js and migration.js.

import { buildAlerts, currentEta, trueCpu, creditBurn, limitingFactors, storedEnergy, upgradeStats, upgradeGapAlerts, msPerTick, CREDIT_FLOOR } from './derive.js';
import { creditReport, mineralRows } from './credits.js';
import { upgraderTime, spawnBusy } from './activity.js';
import { compareRows } from './compare.js';
import { impactList } from './impact.js';
import { roomValue } from './value.js';
import { roomHealth, worst, STATUS_WORD } from './health.js';
import { cpuStatus, bucketStatus, creditsStatus, energyStatus, wasteStatus, isShort, underCapRooms } from './status.js';
import { wasteReport } from './waste.js';
import { migrationReport } from './migration.js';
import { suggestions, command } from './strategy.js';
import { forecasts } from './forecast.js';
import { findUnusual } from './anomaly.js';

const r1 = (v) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : null);
const r2 = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
const ALERT_ORDER = { critical: 0, warning: 1, info: 2 };
const word = (s) => STATUS_WORD[s] || 'Info';

/**
 * @param {object} p
 * @param {object} p.data        the normalised stats frame (/api/stats)
 * @param {object[]} p.history   global history over the range (/api/history)
 * @param {object} p.roomSeries  per-room history over the range (scope=rooms)
 * @param {string} p.range       the range's name, for the reader
 * @param {number} [p.now]
 * @param {object} [p.compare]   this week against the last (/api/history?scope=compare)
 * @param {object} [p.impacts]   each recent change against what followed (scope=impact)
 */
export function buildSummary({ data, history = [], roomSeries = {}, range = '', now = Date.now(), compare = null, impacts = null }) {
  if (!data) return null;
  const rooms = (data.rooms || []).map((r) => (r.owned === undefined ? { ...r, owned: r.rcl > 0 } : r));
  const d = { ...data, rooms };
  const owned = rooms.filter((r) => r.owned);

  // ── CPU ──────────────────────────────────────────────────────────────────
  const limit = Number(d.cpu?.limit) || 20;
  const target = Number(d.cpu?.gates?.remoteSpawn) || limit * 0.9;
  const measured = trueCpu(history);
  const avg = measured ? measured.value : Number(d.cpu?.used) || 0;
  const bucket = Number(d.cpu?.bucket) || 0;
  const bucketChange = history.length > 1 ? Math.round((history.at(-1).cpu_bucket || 0) - (history[0].cpu_bucket || 0)) : null;

  // ── GCL ──────────────────────────────────────────────────────────────────
  const g = d.global?.gcl || {};
  const eta = currentEta(history.filter((r) => r.gcl_progress_total > 0), { progress: 'gcl_progress', total: 'gcl_progress_total', level: 'gcl_level' });

  // ── energy, credits, waste, migration ───────────────────────────────────
  const e = d.global?.energy?.total || null;
  const levers = limitingFactors(d);
  const energyLever = levers.find((f) => f.key === 'energy') || null;
  const underCap = underCapRooms(owned);
  const credits = Number(d.global?.credits) || 0;
  const burn = creditBurn(history);
  const waste = wasteReport(d, { avgCpu: avg, history });
  const migration = migrationReport(d, roomSeries, now);

  const health = owned.map((r) => ({ r, h: roomHealth(r) }));
  const roomsLevel = health.reduce((l, x) => worst(l, x.h.level), 'good');

  const status = {
    gcl: (d.global?.watchdog || []).some((f) => f.code === 'gcl-rate') ? 'warning' : 'good',
    cpu: cpuStatus(avg, { limit, target }),
    bucket: bucketStatus(bucket, avg, { limit, target }),
    energy: energyStatus({ shortRooms: owned.filter(isShort).length, upgradeShare: e && e.in > 0 ? e.upgrade / e.in : null, energyLever }),
    waste: wasteStatus(waste.energy.lost, waste.energy.potential),
    rooms: roomsLevel,
    credits: creditsStatus(credits, burn?.daysToFloor),
    migration: migration.alerts.reduce((l, a) => worst(l, a.level === 'info' ? 'good' : a.level), 'good'),
  };

  const alerts = [...buildAlerts({ data: d, history }), ...migration.alerts, ...upgradeGapAlerts(owned, roomSeries)]
    .sort((a, b) => ALERT_ORDER[a.level] - ALERT_ORDER[b.level])
    .map((a) => ({ level: a.level, title: a.title, detail: a.detail, room: a.room || null, area: a.view || (a.room ? 'rooms' : null) }));
  const actionable = alerts.filter((a) => a.level !== 'info');
  const overall = Object.values(status).reduce((l, s) => worst(l, s === 'neutral' ? 'good' : s), 'good');

  // ── rooms ────────────────────────────────────────────────────────────────
  const ledger = d.global?.energy?.rooms || {};
  const migByRoom = Object.fromEntries(migration.rooms.map((m) => [m.name, m]));
  const bankChange = (name) => {
    const s = roomSeries[name];
    if (!s || s.length < 2) return null;
    const v = (p) => (p.storage_energy || 0) + (p.terminal_energy || 0);
    return v(s.at(-1)) - v(s[0]);
  };
  const roomRows = health
    .sort((a, b) => ({ critical: 0, warning: 1, good: 2 }[a.h.level] - { critical: 0, warning: 1, good: 2 }[b.h.level]) || a.r.name.localeCompare(b.r.name))
    .map(({ r, h }) => {
      const m = migByRoom[r.name];
      const harvest = Number(ledger[r.name]?.harvest);
      return {
        name: r.name, rcl: r.rcl, status: word(h.level), reasons: h.reasons.map((x) => x.text),
        policy: r.policy || null, gclFocus: !!r.gclFocus,
        bank: Math.round(storedEnergy(r)), bankChange: bankChange(r.name),
        spawnFill: r.energyCapacity ? r2(r.energy / r.energyCapacity) : null,
        // Held over the last few points; the frame's 20 ticks read 0 while an
        // upgrader is replaced. upgradeGaps: share of the range near 0.
        upgradePerTick: r1(upgradeStats(r, roomSeries[r.name]).recent),
        upgradeGaps: r2(upgradeStats(r, roomSeries[r.name]).gapShare),
        controller: r.rcl >= 8 ? null : r2(r.controllerProgressTotal ? r.controllerProgress / r.controllerProgressTotal : 0),
        harvestShare: r.harvestCap ? r2(Math.min(1, (harvest || 0) / r.harvestCap)) : null,
        cpu: r2(r.cpuTotal || 0), hostiles: r.hostiles || 0,
        boosted: r.upgradeWork ? `${r.boostedWork || 0}/${r.upgradeWork}` : null,
        // Upgrader time and spawns over the range (bot lib.activity, ECO-45).
        ...(() => {
          const t = upgraderTime(r, roomSeries[r.name]);
          const busy = spawnBusy(r, roomSeries[r.name]);
          return {
            upgraderTime: t ? { upgraders: r1(t.upgraders), upgrading: r2(t.upgradeShare), noUpgrader: r2(t.absent), lostMostTo: t.lost && t.lost.share >= 0.03 ? { act: t.lost.key, share: r2(t.lost.share) } : null } : null,
            spawnBusy: r2(busy),
          };
        })(),
        rebuild: m ? { step: m.step, phase: m.phase, left: m.left, paused: m.paused, stalled: m.stalled } : null,
      };
    });

  // ── what to look at first, as plain sentences ───────────────────────────
  const next = [];
  for (const a of actionable) next.push(`${a.level === 'critical' ? 'ACT' : 'WATCH'}: ${a.title}${a.detail ? ` (${a.detail})` : ''}`);
  const lever = levers[0];
  if (lever && lever.stake >= 1) next.push(`LEVER: ${lever.title} (~${Math.round(lever.stake)} progress/tick at stake)`);
  const leak = waste.energy.items.find((i) => i.kind === 'lost' && i.perTick >= 1);
  if (leak) next.push(`LEAK: ${leak.label}, ${r1(leak.perTick)} energy/tick${leak.rooms?.length ? `, most in ${leak.rooms.join(', ')}` : ''}`);
  if (!migration.rooms.some((r) => r.active) && migration.next) {
    next.push(`MIGRATION: nothing rebuilding; next cheapest is ${migration.next.name} (${Math.round((migration.next.moveEnergy || 0) / 1000)}K energy)`);
  }

  const share = waste.energy.potential ? waste.energy.lost / waste.energy.potential : null;
  const out = {
    generatedAt: new Date(now).toISOString(),
    tick: d.tick || 0,
    range,
    verdict: {
      status: word(overall),
      headline: actionable.length ? `${actionable.length} thing${actionable.length === 1 ? '' : 's'} need${actionable.length === 1 ? 's' : ''} attention` : 'All clear',
      byArea: Object.fromEntries(Object.entries(status).map(([k, v]) => [k, v === 'neutral' ? 'OK' : word(v)])),
    },
    next,
    alerts,
    vitals: {
      gcl: { level: g.level || 0, progress: r2(g.progressTotal ? g.progress / g.progressTotal : 0), etaHours: eta?.msLeft ? r1(eta.msLeft / 3_600_000) : null, perHour: eta?.perHour ? Math.round(eta.perHour) : null },
      cpu: { average: r2(avg), source: measured?.source || 'frame', target, limit, now: r2(Number(d.cpu?.used) || 0), bucket, bucketChange, pixels: d.global?.pixels ?? null },
      energy: e ? {
        inPerTick: r1(e.in), upgradePerTick: r1(e.upgrade), spawnPerTick: r1(e.spawn), bankedPerTick: r1(e.banked),
        upgradeShare: e.in > 0 ? r2(e.upgrade / e.in) : null, roomsShort: owned.filter(isShort).map((r) => r.name), underCap: underCap.map((r) => r.name),
      } : null,
      rooms: { owned: owned.length, cap: g.level || 0, flagged: health.filter((x) => x.h.level !== 'good').map((x) => x.r.name) },
      credits: { value: Math.round(credits), perDay: burn ? Math.round(burn.perDay) : null, daysToReserve: burn?.daysToFloor !== null && burn?.daysToFloor !== undefined ? r1(burn.daysToFloor) : null, reserve: CREDIT_FLOOR },
    },
    levers: levers.map((f) => ({ area: f.key, title: f.title, detail: f.detail, stakePerTick: Math.round(f.stake) })),
    waste: {
      measured: waste.measured,
      energy: {
        lostPerTick: r1(waste.energy.lost), overheadPerTick: r1(waste.energy.overhead), potentialPerTick: r1(waste.energy.potential), lostShare: r2(share),
        items: waste.energy.items.filter((i) => i.measured && i.perTick !== null).map((i) => ({ cause: i.key, label: i.label, kind: i.kind, perTick: r2(i.perTick), rooms: i.rooms || [], why: i.why })),
      },
      cpu: {
        lostPerTick: r2(waste.cpu.lost), overheadPerTick: r2(waste.cpu.overhead),
        items: waste.cpu.items.filter((i) => i.measured && i.perTick !== null).map((i) => ({ cause: i.key, label: i.label, kind: i.kind, perTick: r2(i.perTick), why: i.why })),
        idleByRole: waste.idle.map((x) => ({ role: x.role, creeps: r1(x.creeps), idleShare: r2(x.share), cpu: r2(x.cpu) })),
      },
      rooms: waste.rooms.filter((r) => r.total >= 0.5).map((r) => ({ name: r.name, lostPerTick: r1(r.total), unharvested: r1(r.unharvested), unaccounted: r1(r.other), linkLoss: r1(r.linkLoss), decay: r1(r.decay) })),
    },
    migration: {
      ...migration.totals,
      active: migration.rooms.filter((r) => r.active).map((r) => ({
        name: r.name, step: r.step, phase: r.phase, left: r.moving, paused: r.paused, stalled: r.stalled,
        unchangedHours: r.unchangedMs !== null ? r1(r.unchangedMs / 3_600_000) : null, perHour: r1(r.perHour), etaHours: r.etaMs ? r1(r.etaMs / 3_600_000) : null, note: r.note,
      })),
      next: migration.next ? { name: migration.next.name, moveEnergy: migration.next.moveEnergy, structures: migration.next.left } : null,
      pilotCpuDelta: migration.pilot ? r2(migration.pilot.delta) : null,
    },
    rooms: roomRows,
  };

  // The bot's strategy settings (OPS-01) and the changes the state calls for,
  // each with the console command and the /api/action body that applies it.
  const st = d.global?.strategy || null;
  out.strategy = st ? { values: st.values, changed: st.changed, preset: st.preset, last: st.last } : null;
  out.suggestions = suggestions(out, st?.values || null).map((x) => ({
    level: x.level, title: x.title, why: x.why,
    changes: x.changes.map((c) => ({ setting: c.key, from: c.from, to: c.to })),
    command: command(x.apply),
    action: x.apply.preset ? { action: 'preset', name: x.apply.preset } : { action: 'set', key: Object.keys(x.apply.set)[0], value: Object.values(x.apply.set)[0] },
  }));
  for (const x of out.suggestions) if (x.level !== 'info') out.next.push(`CHANGE: ${x.title}: ${x.why} (${x.command})`);

  // Where the credits go, each room's mineral, and this week against the last.
  const cr = creditReport(d.global?.creditFlow || null, msPerTick(history));
  out.credits = cr ? {
    netPerDay: cr.netDay !== null ? Math.round(cr.netDay) : null,
    spentPerDay: cr.spend.items.map((i) => ({ on: i.key, label: i.label, perDay: i.perDay !== null ? Math.round(i.perDay) : null, share: r2(i.share), setting: i.setting || null })),
    earnedPerDay: cr.income.items.map((i) => ({ from: i.key, label: i.label, perDay: i.perDay !== null ? Math.round(i.perDay) : null })),
    soldPerDay: Object.fromEntries(cr.sold.map((x) => [x.res, x.perDay !== null ? Math.round(x.perDay) : null])),
    missed: cr.missed,
  } : null;
  if (cr?.top && cr.net < 0) out.next.push(`CREDITS: most spent on ${cr.top.label.toLowerCase()} (${Math.round(cr.top.share * 100)}% of spending)${cr.top.setting ? `; setting ${cr.top.setting}` : ''}`);
  const minerals = mineralRows(rooms, d.global?.creditFlow || null);
  out.minerals = minerals.map((m) => ({ room: m.name, type: m.type, state: m.state, status: word(m.level === 'neutral' ? 'good' : m.level), left: m.amount, held: m.stock, keep: m.keep, extractors: m.miners }));
  const idle = minerals.filter((m) => m.level === 'warning');
  if (idle.length) out.next.push(`MINERALS: ${idle.map((m) => `${m.name} ${m.type} ${m.state}`).join(', ')}`);
  const week = compareRows(compare);
  out.week = week ? {
    days: week.days, recorded: { thisWeek: r2(week.coverage.cur), lastWeek: r2(week.coverage.prev) },
    rows: week.rows.map((x) => ({ what: x.label, now: x.text, before: x.prevText, change: x.deltaText, status: x.status === 'neutral' ? 'same' : x.status === 'good' ? 'better' : 'worse' })),
  } : null;

  // What each room gives for its CPU, and whether recent changes helped.
  const value = roomValue(rooms, roomSeries, d.global?.energy?.rooms || {});
  out.roomValue = {
    colonyUpgradePerCpu: r2(value.colony.perCpu),
    rooms: value.rows.map((r) => ({ name: r.name, rcl: r.rcl, upgradePerTick: r1(r.upgrade), cpu: r2(r.cpu), upgradePerCpu: r2(r.perCpu), vsColony: r2(r.ratio), toController: r2(r.toController), note: r.note })),
  };
  const low = value.rows.filter((r) => r.level === 'warning' && r.rcl >= 8);
  if (low.length) out.next.push(`VALUE: ${low.map((r) => `${r.name} ${r.perCpu.toFixed(1)}/CPU`).join(', ')} under half the colony's ${value.colony.perCpu.toFixed(1)} upgrading per CPU`);
  out.changes = impactList(impacts).slice(0, 8).map((c) => ({
    at: new Date(c.ts).toISOString(), change: c.label, source: c.source, verdict: c.measuring ? 'measuring' : c.verdict,
    better: c.better, worse: c.worse, thinHistory: c.thin, sharesWindowWith: c.overlaps,
    figures: c.rows.map((r) => ({ what: r.label, before: r.prevText, after: r.text, change: r.deltaText })),
  }));

  // When things happen at the present rate, and what is out of its usual range.
  out.forecasts = forecasts({ data: d, history, roomSeries, migration, now }).map((f) => ({
    what: f.label, inHours: r1(f.inMs / 3_600_000), at: new Date(f.at).toISOString(), confidence: f.confidence,
    status: f.status === 'neutral' ? 'info' : f.status === 'good' ? 'info' : f.status, detail: f.detail, room: f.room || null,
  }));
  out.unusual = findUnusual({ history, roomSeries, rooms }).map((u) => ({ what: u.text, area: u.area, room: u.room || null, bad: u.bad }));
  out.next.unshift(...out.forecasts.filter((f) => f.status === 'critical').map((f) => `SOON: ${f.what} in ${f.inHours}h (${f.detail})`));
  for (const u of out.unusual.filter((x) => x.bad).slice(0, 3)) out.next.push(`UNUSUAL: ${u.what}`);
  return out;
}

const compact = (n) => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n || 0);
const hoursText = (h) => (h >= 48 ? `${(h / 24).toFixed(1)}d` : `${h}h`);

/** The summary as plain text: what an agent or a person reads first. */
export function summaryText(s) {
  if (!s) return 'No stats yet.';
  const v = s.vitals;
  const lines = [];
  lines.push(`Screeps colony at tick ${s.tick} (${s.generatedAt}, rates over ${s.range})`);
  lines.push(`VERDICT: ${s.verdict.status}: ${s.verdict.headline}`);
  lines.push(`AREAS: ${Object.entries(s.verdict.byArea).map(([k, w]) => `${k} ${w}`).join(' · ')}`);
  lines.push('');
  if (s.next.length) {
    lines.push('LOOK AT FIRST:');
    for (const n of s.next) lines.push(`- ${n}`);
    lines.push('');
  }
  lines.push('VITALS:');
  lines.push(`- GCL ${v.gcl.level} at ${Math.round(v.gcl.progress * 100)}%${v.gcl.etaHours ? `, next in ${hoursText(v.gcl.etaHours)} at ${compact(v.gcl.perHour)} progress/h` : ''}`);
  lines.push(`- CPU ${v.cpu.average} of ${v.cpu.limit} (target ${v.cpu.target}); bucket ${v.cpu.bucket}${v.cpu.bucketChange !== null ? ` (${v.cpu.bucketChange >= 0 ? '+' : ''}${v.cpu.bucketChange} over range)` : ''}`);
  if (v.energy) lines.push(`- Energy ${v.energy.inPerTick}/t in, ${Math.round((v.energy.upgradeShare || 0) * 100)}% to controllers, stores ${v.energy.bankedPerTick >= 0 ? '+' : ''}${v.energy.bankedPerTick}/t; under the 15 cap: ${v.energy.underCap.join(', ') || 'none'}`);
  lines.push(`- Waste ${s.waste.energy.lostPerTick} energy/t lost${s.waste.energy.lostShare !== null ? ` (${Math.round(s.waste.energy.lostShare * 100)}%)` : ''}, ${s.waste.cpu.lostPerTick} CPU/t lost`);
  lines.push(`- Credits ${compact(v.credits.value)}${v.credits.perDay !== null ? `, ${v.credits.perDay >= 0 ? '+' : ''}${compact(v.credits.perDay)}/day` : ''}${v.credits.daysToReserve !== null ? `, ${compact(v.credits.reserve)} reserve in ${v.credits.daysToReserve}d` : ''}`);
  const m = s.migration;
  lines.push(`- Migration ${m.done}/${m.rooms} done, ${m.structuresLeft} structures and ${Math.round(m.energyLeft / 1000)}K energy left${m.active.length ? `; ${m.active.map((a) => `${a.name} ${a.step}${a.phase ? `/${a.phase}` : ''} ${a.left ?? '?'} left${a.stalled ? ' STALLED' : ''}`).join(', ')}` : ''}`);
  if (s.strategy) {
    lines.push(`- Settings: ${s.strategy.changed.length ? s.strategy.changed.map((k) => `${k}=${JSON.stringify(s.strategy.values[k])}`).join(', ') : 'all defaults'}${s.strategy.preset ? ` (preset ${s.strategy.preset})` : ''}`);
  }
  if (s.credits) {
    lines.push(`- Credits flow ${s.credits.netPerDay !== null ? `${s.credits.netPerDay >= 0 ? '+' : ''}${compact(s.credits.netPerDay)}/day` : '?'}: spent on ${s.credits.spentPerDay.map((x) => `${x.on} ${compact(x.perDay)}`).join(', ') || 'nothing'}; earned from ${s.credits.earnedPerDay.map((x) => `${x.from} ${compact(x.perDay)}`).join(', ') || 'nothing'}`);
  }
  if (s.minerals?.length) lines.push(`- Minerals: ${s.minerals.map((m) => `${m.room} ${m.type} ${m.state}`).join(', ')}`);
  if (s.week) {
    lines.push('');
    lines.push(`THIS WEEK VS LAST (recorded ${Math.round(s.week.recorded.thisWeek * 100)}% / ${Math.round(s.week.recorded.lastWeek * 100)}%):`);
    for (const w of s.week.rows) lines.push(`- ${w.what}: ${w.now} (was ${w.before}, ${w.change || 'n/a'}, ${w.status})`);
  }
  if (s.changes?.length) {
    lines.push('');
    lines.push('RECENT CHANGES (6h before against 6h after):');
    for (const c of s.changes) lines.push(`- ${c.at.slice(0, 16)} ${c.change} [${c.source}]: ${c.verdict}${c.better.length ? `; better: ${c.better.join(', ')}` : ''}${c.worse.length ? `; worse: ${c.worse.join(', ')}` : ''}${c.sharesWindowWith.length ? ` (shares its window with ${c.sharesWindowWith.join(', ')})` : ''}${c.thinHistory ? ' (thin history)' : ''}`);
  }
  if (s.forecasts?.length) {
    lines.push('');
    lines.push('WHEN (at the present rate):');
    for (const f of s.forecasts.slice(0, 8)) lines.push(`- ${f.what} in ${hoursText(f.inHours)} [${f.confidence} confidence]: ${f.detail}`);
  }
  if (s.unusual?.length) {
    lines.push('');
    lines.push('UNUSUAL NOW:');
    for (const u of s.unusual.slice(0, 8)) lines.push(`- ${u.what}${u.bad ? ' (bad)' : ''}`);
  }
  if (s.suggestions?.length) {
    lines.push('');
    lines.push('SUGGESTED SETTING CHANGES (POST /api/action with the body shown):');
    for (const x of s.suggestions) lines.push(`- [${x.level}] ${x.title}: ${x.why} -> ${JSON.stringify(x.action)}`);
  }
  lines.push('');
  lines.push('ROOMS (worst first):');
  for (const r of s.rooms) {
    const bits = [
      `RCL${r.rcl}`, r.status, `bank ${r.bank}${r.bankChange !== null ? ` (${r.bankChange >= 0 ? '+' : ''}${r.bankChange})` : ''}`,
      r.spawnFill !== null ? `spawn ${Math.round(r.spawnFill * 100)}%` : null,
      r.rcl >= 8 ? `upgrade ${r.upgradePerTick}/15` : `to next RCL ${Math.round((r.controller || 0) * 100)}%`,
      r.harvestShare !== null ? `harvest ${Math.round(r.harvestShare * 100)}%` : null,
      `cpu ${r.cpu}`,
      r.upgraderTime?.upgrading !== null && r.upgraderTime?.upgrading !== undefined ? `upgraders ${Math.round(r.upgraderTime.upgrading * 100)}% upgrading${r.upgraderTime.lostMostTo ? ` (${r.upgraderTime.lostMostTo.act} ${Math.round(r.upgraderTime.lostMostTo.share * 100)}%)` : ''}` : null,
      r.spawnBusy !== null ? `spawns ${Math.round(r.spawnBusy * 100)}% busy` : null,
      r.rebuild && r.rebuild.step !== 'planned' ? `rebuild ${r.rebuild.step}${r.rebuild.phase ? `/${r.rebuild.phase}` : ''}` : null,
    ].filter(Boolean);
    lines.push(`- ${r.name}: ${bits.join(', ')}${r.reasons.length ? ` | ${r.reasons.join('; ')}` : ''}`);
  }
  return lines.join('\n');
}
