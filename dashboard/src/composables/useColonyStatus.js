// Every verdict the dashboard shows, from the colony's data: the meters, the
// alerts, the forecasts and suggestions, the one list of what needs you (and
// what you snoozed or acknowledged), the Overview's KPIs and chart metrics,
// and each view's state for its tab.
//
// One source for "what needs you": attentionItems. The Overview's headline,
// its tab badge, the tab preview, notifications and the queue all count it,
// so they always agree.

import { computed, ref, watch } from 'vue';
import {
  buildAlerts, currentEta, etaTrend, trueCpu, creditBurn, limitingFactors, upgradeGapAlerts, CREDIT_FLOOR,
} from '../lib/derive.js';
import { roomHealth, worst } from '../lib/health.js';
import { wasteReport, roomWaste } from '../lib/waste.js';
import { migrationReport } from '../lib/migration.js';
import { buildSummary } from '../lib/summary.js';
import { suggestions } from '../lib/strategy.js';
import { forecasts } from '../lib/forecast.js';
import { findUnusual } from '../lib/anomaly.js';
import { collectEvents } from '../lib/events.js';
import { snapshotOf, loadSeen, saveSeen, changesBetween } from '../lib/changes.js';
import { chartEvents } from '../lib/apex.js';
import { creditReport, mineralRows } from '../lib/credits.js';
import { upgraderTime, spawnBusy } from '../lib/activity.js';
import {
  cpuStatus, bucketStatus, creditsStatus, energyStatus as energyStatusOf, wasteStatus as wasteStatusOf, isShort, underCapRooms,
} from '../lib/status.js';
import { fmtInt, fmtCompact, fmtCredits, fmtDuration, fmtSigned, fmtPct } from '../lib/format.js';
import { usePref } from '../lib/prefs.js';
import { shiftSeries } from '../lib/trends.js';
import { RANGES } from './useColonyData.js';

export const ALERT_ORDER = { critical: 0, warning: 1, info: 2 };
const GCL_KEYS = { progress: 'gcl_progress', total: 'gcl_progress_total', level: 'gcl_level' };
// The credit runway gauge's scale: a month. Past it, the arc is full.
const RUNWAY_DAYS = 30;

export function useColonyStatus(colony, { viewName = (v) => v } = {}) {
  const { data, scoped, rooms, ownedRooms, history, roomSeries, range, now, actionLog, deploys } = colony;

  // ── CPU ──────────────────────────────────────────────────────────────────
  const cpuLimit = computed(() => Number(data.value?.cpu?.limit) || 20);
  const cpuMeasure = computed(() => trueCpu(history.value));
  const avgCpu = computed(() => (cpuMeasure.value ? cpuMeasure.value.value : Number(data.value?.cpu?.used) || 0));
  // Target: where remote creeps stop spawning (18 since 2026-12-14).
  const cpuTarget = computed(() => Number(data.value?.cpu?.gates?.remoteSpawn) || cpuLimit.value * 0.9);
  const cpuMeter = computed(() => {
    const g = data.value?.cpu?.gates || {};
    const v = avgCpu.value;
    return {
      value: v, max: cpuLimit.value,
      status: cpuStatus(v, { limit: cpuLimit.value, target: cpuTarget.value }),
      markers: [
        { at: g.pixels || cpuLimit.value * 0.85, label: `pixels stop above ${g.pixels || cpuLimit.value * 0.85}` },
        { at: cpuTarget.value, label: `target ${cpuTarget.value}` },
      ],
      caption: `of the ${cpuLimit.value} limit`,
    };
  });
  const bucketMeter = computed(() => {
    const b = Number(data.value?.cpu?.bucket) || 0;
    return {
      value: b, max: 10000,
      status: bucketStatus(b, avgCpu.value, { limit: cpuLimit.value, target: cpuTarget.value }),
      caption: `${Math.round(b / 100)}% of 10K${b >= 10000 ? ' · full' : ''}`,
    };
  });

  // ── GCL ──────────────────────────────────────────────────────────────────
  const gclRows = computed(() => history.value.filter((r) => r.gcl_progress_total > 0));
  const gclEta = computed(() => currentEta(gclRows.value, GCL_KEYS));
  const gclSeries = computed(() => etaTrend(gclRows.value, GCL_KEYS).perHour);
  const gclMeter = computed(() => {
    const g = data.value?.global?.gcl;
    if (!g?.progressTotal) return null;
    return { value: g.progress, max: g.progressTotal, status: 'neutral', caption: `to GCL ${g.level + 1}` };
  });

  // ── credits ──────────────────────────────────────────────────────────────
  const burn = computed(() => creditBurn(history.value));
  const creditInfo = computed(() => creditReport(data.value?.global?.creditFlow || null, colony.tickMs.value));
  const creditsLevel = computed(() => creditsStatus(Number(data.value?.global?.credits) || 0, burn.value?.daysToFloor));
  // Runway: days until the 1M reserve (CREDIT_FLOOR, the bot's buying floor,
  // ECO-25) at the present burn, on a month's arc. Not falling: the arc is
  // full and says so; no other denominator is invented for it.
  const creditRunway = computed(() => {
    const days = burn.value?.daysToFloor;
    if (days === null || days === undefined) {
      return {
        value: RUNWAY_DAYS, max: RUNWAY_DAYS, status: creditsLevel.value, display: `>${RUNWAY_DAYS}d`,
        caption: burn.value ? 'runway · not falling' : 'runway · measuring',
      };
    }
    return {
      value: Math.min(days, RUNWAY_DAYS), max: RUNWAY_DAYS, status: creditsLevel.value,
      display: days > RUNWAY_DAYS ? `>${RUNWAY_DAYS}d` : `${days < 10 ? days.toFixed(1) : Math.round(days)}d`,
      markers: [{ at: 3, label: '3 days: Act' }, { at: 7, label: '7 days: Watch' }],
      caption: 'runway to 1M',
    };
  });
  const marketSub = computed(() => {
    const m = data.value?.global?.market;
    const b = burn.value;
    if (b && b.perDay < 0) {
      const top = creditInfo.value?.top;
      const perDay = `${fmtCompact(-b.perDay)}/day spent${top ? `, most on ${top.short}` : ''}`;
      return b.daysToFloor !== null ? `${perDay} · 1M reserve in ${b.daysToFloor.toFixed(1)}d` : perDay;
    }
    if (!m) return '';
    const parts = [];
    // A window's spend only while that buyer is buying.
    if (m.energySpent && !/^not buying/.test(m.energyBuyStatus || '')) parts.push(`${fmtCompact(m.energySpent)} on energy`);
    if (m.boostSpent && !/no acceptable order/.test(m.boostBuyStatus || '')) parts.push(`${fmtCompact(m.boostSpent)} on boosts`);
    if (parts.length) return `spent ${parts.join(', ')}`;
    if (!m.energyBuyStatus) return 'no buying this window';
    return /^not buying/.test(m.energyBuyStatus) ? m.energyBuyStatus : `not buying: ${m.energyBuyStatus}`;
  });
  const mineralList = computed(() => mineralRows(rooms.value, data.value?.global?.creditFlow || null));

  // ── the colony as /api/summary sees it, and what it calls for ────────────
  const colonySummary = computed(() => (scoped.value ? buildSummary({ data: scoped.value, history: history.value, roomSeries: roomSeries.value, range: range.value, now: now.value }) : null));
  const advice = computed(() => suggestions(colonySummary.value, data.value?.global?.strategy?.values || null));
  const migration = computed(() => migrationReport(scoped.value, roomSeries.value, now.value));

  const alerts = computed(() => [
    ...buildAlerts({ data: scoped.value, history: history.value }),
    ...migration.value.alerts,
    ...upgradeGapAlerts(ownedRooms.value, roomSeries.value),
  ].sort((a, b) => ALERT_ORDER[a.level] - ALERT_ORDER[b.level]));

  // ── areas ────────────────────────────────────────────────────────────────
  const energyTotal = computed(() => data.value?.global?.energy?.total || null);
  const factors = computed(() => limitingFactors(scoped.value));
  const energyLever = computed(() => factors.value.find((f) => f.key === 'energy') || null);
  const underCap = computed(() => underCapRooms(ownedRooms.value).length);
  const roomLevels = computed(() => ownedRooms.value.map((r) => roomHealth(r, roomSeries.value[r.name]).level));
  const roomsStatus = computed(() => roomLevels.value.reduce((l, x) => worst(l, x), 'good'));
  const roomsFlagged = computed(() => roomLevels.value.filter((l) => l !== 'good').length);
  const energyStatus = computed(() => {
    const e = energyTotal.value;
    return energyStatusOf({
      shortRooms: ownedRooms.value.filter(isShort).length,
      upgradeShare: e && e.in > 0 ? e.upgrade / e.in : null,
      energyLever: energyLever.value,
    });
  });
  // Energy lost against what the sources give: under 8% is fine, over 15% a problem.
  const waste = computed(() => wasteReport(scoped.value, { avgCpu: avgCpu.value, history: history.value }));
  const wasteStatus = computed(() => wasteStatusOf(waste.value.energy.lost, waste.value.energy.potential));
  const upgraderWorst = computed(() => ownedRooms.value
    .map((r) => ({ name: r.name, t: upgraderTime(r, roomSeries.value[r.name]) }))
    .filter((x) => x.t && x.t.upgradeShare !== null)
    .sort((a, b) => a.t.upgradeShare - b.t.upgradeShare)[0] || null);

  // ── insight: forecasts, unusual movements, events ────────────────────────
  const forecastList = computed(() => (scoped.value
    ? forecasts({ data: scoped.value, history: history.value, roomSeries: roomSeries.value, migration: migration.value, now: now.value })
    : []));
  const unusualList = computed(() => findUnusual({ history: history.value, roomSeries: roomSeries.value, rooms: rooms.value }));
  const roomFlags = computed(() => {
    const out = {};
    for (const u of unusualList.value) {
      if (u.room && !out[u.room]) out[u.room] = { text: u.text, short: u.text.replace(`${u.room} `, ''), bad: u.bad };
    }
    return out;
  });
  // What happened in the range, marked on every time chart (lib/apex.js).
  const events = computed(() => collectEvents({
    data: data.value, history: history.value, roomSeries: roomSeries.value, actions: actionLog.value, deploys: deploys.value,
    since: history.value.length ? Number(history.value[0].ts) : 0,
  }));
  watch(events, (e) => { chartEvents.value = e; }, { immediate: true });

  // ── what needs you ───────────────────────────────────────────────────────
  // Alerts, forecasts close enough to act on, and the setting changes the
  // colony's state calls for; worst first; a forecast that repeats an alert
  // is dropped. Ids are stable (not list positions), so a snooze or an
  // acknowledgement sticks to its item across refreshes.
  const queue = computed(() => {
    const out = [];
    const seen = new Set();
    const add = (item) => {
      const k = item.title.toLowerCase();
      if (seen.has(k)) return;
      seen.add(k);
      out.push(item);
    };
    const actionFor = (room, v) => (room ? 'Open room' : v ? `Open ${viewName(v)}` : null);
    for (const a of alerts.value) {
      add({ id: `alert-${a.title}`, level: a.level, title: a.title, detail: a.detail, room: a.room, view: a.view, action: actionFor(a.room, a.view) });
    }
    for (const f of forecastList.value) {
      if (f.status !== 'critical' && f.status !== 'warning') continue;
      add({ id: `fc-${f.key}`, level: f.status, title: f.label, detail: f.detail, when: `in ${fmtDuration(f.inMs)}`, room: f.room, view: f.area, action: actionFor(f.room, f.area) });
    }
    for (const a of advice.value) {
      add({
        id: `adv-${a.id}`, level: a.level === 'info' ? 'info' : a.level, title: a.title, detail: a.why, view: 'controls', action: 'Review',
        // Applied from the queue through the same confirm dialog as Controls.
        apply: a.changes?.length ? { title: a.title, changes: a.changes, apply: a.apply } : null,
      });
    }
    return out.sort((x, y) => ALERT_ORDER[x.level] - ALERT_ORDER[y.level]);
  });

  // Triage, remembered across reloads: { [id]: { until } } snoozed until a
  // time, { [id]: { ack: signature } } acknowledged until the item changes
  // (its level or title), so a worse version of it comes back.
  const triage = usePref('queue.triage', {});
  const sigOf = (item) => `${item.level}|${item.title}`;
  const triageOf = (item) => {
    const t = triage.value[item.id];
    if (!t) return null;
    if (t.until && t.until > now.value) return { kind: 'snoozed', until: t.until };
    if (t.ack && t.ack === sigOf(item)) return { kind: 'acked', at: t.at };
    return null;
  };
  const attentionItems = computed(() => queue.value.filter((i) => !triageOf(i)));
  const setAside = computed(() => queue.value.map((i) => ({ ...i, triage: triageOf(i) })).filter((i) => i.triage));
  function snooze(item, ms) { triage.value = { ...triage.value, [item.id]: { until: Date.now() + ms } }; }
  function acknowledge(item) { triage.value = { ...triage.value, [item.id]: { ack: sigOf(item), at: Date.now() } }; }
  function restore(item) { const t = { ...triage.value }; delete t[item.id]; triage.value = t; }
  // Forget what no longer applies: expired snoozes, items gone from the queue.
  watch(queue, (q) => {
    const ids = new Set(q.map((i) => i.id));
    const t = Object.fromEntries(Object.entries(triage.value).filter(([id, v]) => ids.has(id) && (!v.until || v.until > Date.now())));
    if (Object.keys(t).length !== Object.keys(triage.value).length) triage.value = t;
  });
  const needsYou = computed(() => attentionItems.value.filter((i) => i.level === 'critical' || i.level === 'warning'));

  const verdict = computed(() => {
    const act = needsYou.value.filter((i) => i.level === 'critical').length;
    const n = needsYou.value.length;
    const owned = ownedRooms.value.length;
    return {
      level: act ? 'critical' : n ? 'warning' : 'good',
      count: n,
      headline: n ? `${n} thing${n === 1 ? '' : 's'} need${n === 1 ? 's' : ''} you` : 'All clear',
      detail: [
        `${owned - roomsFlagged.value} of ${owned} rooms healthy`,
        `CPU ${avgCpu.value.toFixed(1)}, target ${cpuTarget.value}`,
        gclEta.value?.msLeft ? `GCL ${(data.value?.global?.gcl?.level || 0) + 1} in ${fmtDuration(gclEta.value.msLeft)}` : null,
        setAside.value.length ? `${setAside.value.length} set aside` : null,
      ].filter(Boolean).join(' · '),
    };
  });

  // ── each view's state, for its tab ───────────────────────────────────────
  const TONE_LEVEL = { rose: 'critical', amber: 'warning', emerald: 'good' };
  const tabStatus = computed(() => {
    const boosts = factors.value.find((f) => f.key === 'boosts');
    const cpuWaste = waste.value.measured && waste.value.cpu.used
      ? (waste.value.cpu.lost / waste.value.cpu.used > 0.08 ? 'critical' : waste.value.cpu.lost / waste.value.cpu.used > 0.03 ? 'warning' : 'good')
      : 'good';
    return {
      overview: { count: verdict.value.count || null, level: verdict.value.level },
      rooms: { count: roomsFlagged.value || null, level: roomsStatus.value },
      growth: { level: boosts ? TONE_LEVEL[boosts.tone] || 'good' : 'good' },
      economy: { level: worst(energyStatus.value, creditsLevel.value, wasteStatus.value === 'neutral' ? 'good' : wasteStatus.value) },
      systems: { level: worst(cpuMeter.value.status, bucketMeter.value.status, cpuWaste) },
      layout: { level: migration.value.alerts.reduce((l, a) => worst(l, a.level === 'info' ? 'good' : a.level), 'good') },
      controls: {
        count: advice.value.filter((a) => a.level !== 'info').length || null,
        level: advice.value.reduce((l, a) => worst(l, a.level === 'info' ? 'good' : a.level), 'good'),
      },
    };
  });

  // ── the Overview's four decision metrics and its chart ───────────────────
  const focusKey = usePref('overview.focus', 'gcl');
  const periodLabel = computed(() => (range.value === 'all' ? 'over all history' : `over ${range.value}`));
  // The change over the range: the mean of the last tenth of the points
  // against the first tenth, so one noisy sample does not set the direction.
  function rangeDelta(values, { higherIsBetter = true, fmt = fmtCompact, epsilon = 0 } = {}) {
    const v = values.filter(Number.isFinite);
    if (v.length < 4) return null;
    const k = Math.max(2, Math.round(v.length / 10));
    const mean = (a) => a.reduce((n, x) => n + x, 0) / a.length;
    const d = mean(v.slice(-k)) - mean(v.slice(0, k));
    const flat = Math.abs(d) <= epsilon;
    return { text: fmtSigned(flat ? 0 : d, fmt), direction: flat ? 'flat' : d > 0 ? 'up' : 'down', good: flat ? null : (d > 0) === higherIsBetter, period: periodLabel.value };
  }
  const cpuSeries = computed(() => {
    const h = history.value;
    // The bot's own 100-tick average where it reports one: a single sample is noisy.
    const avg = h.some((r) => Number.isFinite(r.metrics?.cpuAvg));
    return h.map((r) => [Number(r.ts), Number(avg ? r.metrics?.cpuAvg : r.cpu_used)]);
  });
  const energySeries = computed(() => history.value.map((r) => [Number(r.ts), Number(r.metrics?.energy_banked ?? NaN)]));
  const creditSeries = computed(() => history.value.map((r) => [Number(r.ts), Number(r.credits)]));
  const valuesOf = (pairs) => pairs.map(([, v]) => v);

  // Each KPI: its figure, and a gauge whose caption names what the arc
  // measures (it is not always the figure: GCL's figure is a rate, its arc
  // the progress to the next level).
  const kpis = computed(() => {
    const d = data.value;
    if (!d) return [];
    const g = d.global?.gcl || {};
    const level = g.level || 0;
    const eta = gclEta.value;
    const e = energyTotal.value;
    const gclRateDown = (d.global?.watchdog || []).some((f) => f.code === 'gcl-rate');
    const pct = g.progressTotal ? g.progress / g.progressTotal : 0;
    const energyMeter = e && e.in > 0
      ? { value: e.upgrade, max: e.in, status: energyStatus.value, markers: [{ at: e.in * 0.6, label: '60% to controllers' }], caption: 'to controllers' }
      : null;
    return [
      {
        key: 'gcl', label: 'GCL progress', to: 'growth', toLabel: 'Growth',
        value: eta?.perHour ? fmtCompact(eta.perHour) : '—', unit: 'an hour',
        sub: eta?.msLeft ? `GCL ${level + 1} in ${fmtDuration(eta.msLeft)} · ${fmtPct(pct, 1)} there` : `GCL ${level} · ${fmtPct(pct, 1)} to ${level + 1}`,
        status: gclRateDown ? 'warning' : 'neutral',
        delta: rangeDelta(valuesOf(gclSeries.value), { higherIsBetter: true }),
        meter: gclMeter.value,
      },
      {
        key: 'cpu', label: 'CPU', to: 'systems', toLabel: 'Systems',
        value: avgCpu.value.toFixed(1), unit: `of ${cpuLimit.value}`,
        sub: `target ${cpuTarget.value} · bucket ${fmtCompact(d.cpu?.bucket)}`,
        status: worst(cpuMeter.value.status, bucketMeter.value.status),
        delta: rangeDelta(valuesOf(cpuSeries.value), { higherIsBetter: false, fmt: (n) => n.toFixed(1), epsilon: 0.05 }),
        meter: { ...cpuMeter.value, display: avgCpu.value.toFixed(1) },
      },
      {
        key: 'energy', label: 'Energy banked', to: 'economy', toLabel: 'Economy',
        value: e ? fmtSigned(e.banked || 0, (n) => n.toFixed(0)) : '—', unit: 'a tick',
        sub: [
          e && e.in > 0 ? `${fmtPct(e.upgrade / e.in)} of income to controllers` : 'no energy flow reported',
          underCap.value ? `${underCap.value} held under the cap` : null,
        ].filter(Boolean).join(' · '),
        status: energyStatus.value,
        delta: rangeDelta(valuesOf(energySeries.value), { higherIsBetter: true, fmt: (n) => n.toFixed(0), epsilon: 0.5 }),
        meter: energyMeter,
      },
      {
        key: 'credits', label: 'Credits', to: 'economy', toLabel: 'Economy',
        value: fmtCredits(d.global?.credits), unit: '', title: `${fmtInt(d.global?.credits)} credits`,
        sub: marketSub.value,
        status: creditsLevel.value,
        delta: rangeDelta(valuesOf(creditSeries.value), { higherIsBetter: true }),
        meter: creditRunway.value,
      },
    ];
  });

  // The period before the range, on this range's time axis: the faint line
  // behind the focus chart's (the same measures, from colony.prevHistory).
  const prevSpan = computed(() => RANGES.find((r) => r.key === range.value)?.ms || null);
  const prevOf = (fn) => {
    const rows = colony.prevHistory.value;
    if (!prevSpan.value || !rows?.length || colony.prevFor.value !== range.value) return [];
    return shiftSeries(fn(rows), prevSpan.value);
  };
  const prevSeries = computed(() => ({
    gcl: prevOf((rows) => etaTrend(rows.filter((r) => r.gcl_progress_total > 0), GCL_KEYS).perHour),
    cpu: prevOf((rows) => {
      const avg = rows.some((r) => Number.isFinite(r.metrics?.cpuAvg));
      return rows.map((r) => [Number(r.ts), Number(avg ? r.metrics?.cpuAvg : r.cpu_used)]);
    }),
    energy: prevOf((rows) => rows.map((r) => [Number(r.ts), Number(r.metrics?.energy_banked ?? NaN)])),
    credits: prevOf((rows) => rows.map((r) => [Number(r.ts), Number(r.credits)])),
  }));

  const focusMetrics = computed(() => {
    const g = data.value?.cpu?.gates || {};
    const prev = prevSeries.value;
    return [
      { key: 'gcl', label: 'GCL', title: 'GCL progress an hour', note: 'rolling rate', data: gclSeries.value, prev: prev.gcl, format: (v) => `${fmtCompact(v)}/h`, axis: (v) => fmtCompact(v) },
      {
        key: 'cpu', label: 'CPU', title: 'CPU a tick', note: 'the bot\'s 100-tick average',
        data: cpuSeries.value, prev: prev.cpu, format: (v) => Number(v).toFixed(2), axis: (v) => Number(v).toFixed(0),
        lines: [
          { y: cpuTarget.value, label: `target ${cpuTarget.value}: remote spawning stops above` },
          { y: cpuLimit.value, label: `limit ${cpuLimit.value}`, tone: 'critical' },
          ...(g.pixels && g.pixels !== cpuTarget.value ? [{ y: g.pixels, label: `pixels stop above ${g.pixels}` }] : []),
        ],
      },
      {
        key: 'energy', label: 'Energy', title: 'Energy banked a tick', note: 'income less spending',
        data: energySeries.value, prev: prev.energy, format: (v) => `${fmtSigned(v, (n) => n.toFixed(1))}/t`, axis: (v) => Number(v).toFixed(0),
        lines: [{ y: 0, label: 'break-even' }],
      },
      {
        key: 'credits', label: 'Credits', title: 'Credits', note: 'market balance, changing trade by trade', step: true,
        data: creditSeries.value, prev: prev.credits, format: (v) => fmtInt(v), axis: (v) => fmtCompact(v),
        lines: [{ y: CREDIT_FLOOR, label: '1M reserve: mineral buying stops below', tone: 'critical' }],
      },
    ];
  });

  // ── since you last looked ────────────────────────────────────────────────
  const seenPrev = ref(loadSeen());
  const currentSnap = computed(() => (data.value ? snapshotOf({
    tick: data.value.tick || 0,
    alerts: alerts.value,
    rooms: ownedRooms.value,
    levels: Object.fromEntries(ownedRooms.value.map((r) => [r.name, roomHealth(r, roomSeries.value[r.name]).level])),
    gcl: { level: data.value.global?.gcl?.level || 0, perHour: gclEta.value?.perHour || null },
    settings: data.value.global?.strategy?.values || null,
    migration: migration.value,
    unusual: unusualList.value,
  }) : null));
  const changeList = computed(() => changesBetween(seenPrev.value?.snap, currentSnap.value));
  function markSeen() {
    if (!currentSnap.value) return;
    saveSeen(currentSnap.value);
    seenPrev.value = loadSeen();
  }
  // The first visit has nothing to compare with: start from now.
  watch(currentSnap, (snap) => { if (snap && !seenPrev.value) { saveSeen(snap); seenPrev.value = { ts: Date.now(), snap, first: true }; } });
  // Leaving after a real look: what is on screen counts as seen.
  let visibleSince = Date.now();
  function onLeave() {
    if (document.visibilityState === 'visible') { visibleSince = Date.now(); return; }
    if (Date.now() - visibleSince >= 30_000 && currentSnap.value) saveSeen(currentSnap.value);
  }

  // ── the room drawer's whole picture ──────────────────────────────────────
  function drawerExtrasFor(r) {
    if (!r || !r.owned) return null;
    const h = roomHealth(r, roomSeries.value[r.name]);
    return {
      level: h.level,
      reasons: h.reasons.map((x) => x.text),
      alerts: alerts.value.filter((a) => a.room === r.name),
      forecasts: forecastList.value.filter((f) => f.room === r.name),
      unusual: unusualList.value.filter((u) => u.room === r.name),
      budget: r.budget || null,
      waste: roomWaste(scoped.value).find((x) => x.name === r.name) || null,
      rebuild: migration.value.rooms.find((x) => x.name === r.name) || null,
      upgraders: upgraderTime(r, roomSeries.value[r.name]),
      spawnBusy: spawnBusy(r, roomSeries.value[r.name]),
      mineral: mineralList.value.find((m) => m.name === r.name) || null,
    };
  }

  return {
    cpuLimit, cpuMeasure, avgCpu, cpuTarget, cpuMeter, bucketMeter, gclEta, gclMeter,
    burn, creditInfo, creditsLevel, creditRunway, mineralList,
    colonySummary, advice, migration, alerts,
    energyTotal, factors, energyLever, underCap, roomsStatus, roomsFlagged, energyStatus, waste, wasteStatus, upgraderWorst,
    forecastList, unusualList, roomFlags,
    queue, attentionItems, setAside, needsYou, snooze, acknowledge, restore, verdict, tabStatus,
    focusKey, kpis, focusMetrics,
    seenPrev, changeList, markSeen, onLeave,
    drawerExtrasFor,
  };
}
