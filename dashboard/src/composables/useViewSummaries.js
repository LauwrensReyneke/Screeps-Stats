// What each view says first: its answer in a sentence, its headline figures
// as tiles, the sections a long view jumps between, and the one line each
// folded section shows. The tab previews (hovering a tab) are built for the
// hovered tab only, when it is hovered: previewFor(key).

import { computed } from 'vue';
import { storedEnergy, bankOf, upgradeStats, atCap, RCL8_CAP } from '../lib/derive.js';
import { roomHealth, worst } from '../lib/health.js';
import { roomValue } from '../lib/value.js';
import { fmtInt, fmtCompact, fmtDuration, fmtBytes, fmtSigned, fmtPct, fmtCredits } from '../lib/format.js';

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const shareStatus = (share, good, warn) => (share >= good ? 'good' : share >= warn ? 'warning' : 'critical');

export function useViewSummaries(colony, status) {
  const { data, ownedRooms, rooms, roomSeries, history, range } = colony;
  const s = status;

  // ── Rooms: healthy, banked and which way, at the cap, spawns ready ───────
  const roomsTiles = computed(() => {
    const owned = ownedRooms.value;
    if (!owned.length) return [];
    const n = owned.length;
    const healthy = owned.filter((r) => roomHealth(r, roomSeries.value[r.name]).level === 'good').length;
    const firstIssue = owned.map((r) => ({ r, h: roomHealth(r, roomSeries.value[r.name]) })).find((x) => x.h.level !== 'good');
    const bank = owned.reduce((sum, r) => sum + storedEnergy(r), 0);
    const deltas = owned.map((r) => {
      const sr = roomSeries.value[r.name];
      return sr && sr.length > 1 ? bankOf(sr.at(-1)) - bankOf(sr[0]) : null;
    }).filter((x) => x !== null);
    const falling = deltas.filter((x) => x < 0).length;
    const net = deltas.reduce((sum, x) => sum + x, 0);
    const rcl8 = owned.filter((r) => r.rcl >= 8);
    // The rate each holds over its last points (one frame reads 0 while an
    // upgrader is replaced); the shared rule says what counts as the cap.
    const held = (r) => upgradeStats(r, roomSeries.value[r.name]).recent;
    const atCapN = rcl8.filter((r) => atCap(held(r))).length;
    const under = rcl8.filter((r) => !atCap(held(r))).sort((a, b) => held(a) - held(b));
    const fill = (r) => (r.energyCapacity ? r.energy / r.energyCapacity : 0);
    const ready = owned.filter((r) => r.energyCapacity && fill(r) >= 0.7).length;
    const low = owned.filter((r) => r.energyCapacity && fill(r) < 0.7).sort((a, b) => fill(a) - fill(b));
    const capShare = rcl8.length ? atCapN / rcl8.length : 1;
    const healthStatus = healthy === n ? 'good' : s.roomsStatus.value;
    const capStatus = capShare >= 0.8 ? 'good' : capShare >= 0.5 ? 'warning' : 'critical';
    const readyStatus = ready >= n - 1 ? 'good' : ready >= n - 3 ? 'warning' : 'critical';
    return [
      {
        gauge: true, label: 'Healthy', status: healthStatus, value: `${healthy} / ${n}`,
        sub: firstIssue ? `${firstIssue.r.name}: ${firstIssue.h.reasons[0].text}` : 'nothing flagged',
        meter: { value: healthy, max: n, status: healthStatus, caption: 'rooms OK' },
      },
      {
        label: 'Banked', status: falling > n / 2 ? 'warning' : 'neutral', value: fmtCompact(bank),
        sub: `${fmtSigned(net)} over ${range.value} · ${plural(falling, 'room')} falling`,
      },
      {
        gauge: true, label: 'Upgrading at the cap', status: capStatus, value: `${atCapN} / ${rcl8.length}`,
        sub: under.length ? `lowest: ${under.slice(0, 3).map((r) => `${r.name} ${held(r).toFixed(0)}`).join(', ')}` : `every RCL8 room at ${RCL8_CAP}`,
        meter: { value: atCapN, max: Math.max(1, rcl8.length), status: capStatus, caption: 'RCL8 at the cap' },
      },
      {
        gauge: true, label: 'Spawns ready', status: readyStatus, value: `${ready} / ${n}`,
        sub: low.length ? `lowest: ${low.slice(0, 3).map((r) => `${r.name} ${fmtPct(fill(r))}`).join(', ')}` : 'every room 70% or more',
        meter: { value: ready, max: n, status: readyStatus, caption: 'rooms 70%+ full' },
      },
    ];
  });

  // ── Growth: to the next level, the rate, boosted share, boost stock ──────
  const growthTiles = computed(() => {
    const d = data.value;
    if (!d) return [];
    const g = d.global?.gcl || {};
    const owned = ownedRooms.value;
    const work = owned.reduce((n, r) => n + (r.upgradeWork || 0), 0);
    const boosted = owned.reduce((n, r) => n + (r.boostedWork || 0), 0);
    const chem = d.global?.chem;
    const stock = chem ? (chem.stock?.GH2O || 0) + (chem.stock?.GH || 0) : 0;
    const target = chem?.target || 3000;
    const eta = s.gclEta.value;
    const share = work ? boosted / work : 0;
    const boostStatus = share >= 0.5 ? 'good' : share >= 0.25 ? 'warning' : 'critical';
    const stockStatus = stock / target >= 0.66 ? 'good' : stock / target >= 0.33 ? 'warning' : 'critical';
    return [
      {
        gauge: true, label: `To GCL ${(g.level || 0) + 1}`, status: 'neutral',
        value: g.progressTotal ? fmtPct(g.progress / g.progressTotal, 1) : '—',
        sub: eta?.msLeft ? `${fmtDuration(eta.msLeft)} to go` : `${fmtCompact(g.progress)} of ${fmtCompact(g.progressTotal)}`,
        meter: { value: g.progress || 0, max: g.progressTotal || 1, status: 'neutral', caption: 'of the level' },
      },
      { label: 'GCL an hour', status: 'neutral', value: eta?.perHour ? fmtCompact(eta.perHour) : '—', sub: 'controller progress, recent rate' },
      {
        gauge: true, label: 'Upgraders boosted', status: boostStatus, value: fmtPct(share), sub: `${boosted} of ${work} WORK`,
        meter: { value: boosted, max: Math.max(1, work), status: boostStatus, markers: [{ at: work * 0.5, label: 'half boosted' }], caption: 'of WORK' },
      },
      ...(chem ? [{
        gauge: true, label: 'Boost stock', status: stockStatus, value: fmtCompact(stock),
        sub: `of ${fmtCompact(target)} · GH2O ${fmtCompact(chem.stock?.GH2O)}`,
        meter: { value: stock, max: target, status: stockStatus, caption: 'of target' },
      }] : []),
    ];
  });

  // ── Economy and Systems: their headline ratios ────────────────────────────
  const economyTiles = computed(() => {
    const e = data.value?.global?.energy?.total;
    if (!e || !(e.in > 0)) return [];
    const toCtl = e.upgrade / e.in;
    const spawn = e.spawn / e.in;
    const spawnStatus = spawn <= 0.25 ? 'good' : spawn <= 0.35 ? 'warning' : 'critical';
    return [
      {
        gauge: true, label: 'Energy to controllers', value: fmtPct(toCtl), sub: `${Math.round(e.upgrade)} of ${Math.round(e.in)} a tick`,
        status: shareStatus(toCtl, 0.6, 0.45), meter: { value: e.upgrade, max: e.in, status: shareStatus(toCtl, 0.6, 0.45), caption: 'of income' },
      },
      {
        gauge: true, label: 'Spent on spawning', value: fmtPct(spawn), sub: `${Math.round(e.spawn)} a tick · lower is better`,
        status: spawnStatus, meter: { value: e.spawn, max: e.in, status: spawnStatus, caption: 'of income' },
      },
      {
        gauge: true, label: 'Credit runway', value: s.creditRunway.value.display, sub: `${fmtCredits(data.value?.global?.credits)} credits`,
        status: s.creditsLevel.value, meter: s.creditRunway.value,
      },
    ];
  });
  const systemsTiles = computed(() => {
    const d = data.value;
    if (!d) return [];
    const bucket = Number(d.cpu?.bucket) || 0;
    const perCreep = Number(d.cpuPerCreep) || 0;
    return [
      {
        gauge: true, label: 'CPU', value: s.avgCpu.value.toFixed(1), sub: `target ${s.cpuTarget.value} · limit ${s.cpuLimit.value}`,
        status: s.cpuMeter.value.status, meter: { ...s.cpuMeter.value, display: s.avgCpu.value.toFixed(1) },
      },
      {
        gauge: true, label: 'Bucket', value: fmtCompact(bucket), sub: `${fmtInt(d.global?.pixels)} pixels`,
        status: s.bucketMeter.value.status, meter: { ...s.bucketMeter.value, display: fmtCompact(bucket), caption: 'of 10K' },
      },
      {
        gauge: true, label: 'CPU per creep', value: perCreep.toFixed(3), sub: 'one action is 0.2 · lower is better',
        status: perCreep <= 0.3 ? 'good' : perCreep <= 0.4 ? 'warning' : 'critical',
        meter: { value: perCreep, max: 0.5, status: perCreep <= 0.3 ? 'good' : perCreep <= 0.4 ? 'warning' : 'critical', display: perCreep.toFixed(2), caption: 'of 0.5' },
      },
    ];
  });

  // ── each view's answer, in a sentence ─────────────────────────────────────
  function summaryFor(v) {
    const d = data.value;
    if (!d) return null;
    if (v === 'rooms') {
      const flagged = ownedRooms.value.map((r) => ({ r, h: roomHealth(r, roomSeries.value[r.name]) })).filter((x) => x.h.level !== 'good');
      return {
        status: s.roomsStatus.value,
        headline: flagged.length ? `${plural(flagged.length, 'room')} of ${ownedRooms.value.length} to look at` : `All ${ownedRooms.value.length} rooms healthy`,
        detail: flagged.map((x) => `${x.r.name}: ${x.h.reasons[0].text}`).join(' · '),
        tiles: roomsTiles.value,
      };
    }
    if (v === 'layout') {
      const m = s.migration.value;
      const t = m.totals;
      const moving = m.rooms.filter((r) => r.active);
      const stalled = m.rooms.filter((r) => r.stalled);
      return {
        status: s.tabStatus.value.layout.level,
        headline: moving.length
          ? `${moving.map((r) => `${r.name} ${r.step === 'moving' ? `moving (${r.phase || r.stage}, ${r.moving ?? '?'} left)` : 'banking energy'}`).join('; ')} · ${t.done} of ${t.rooms} done`
          : `Nothing rebuilding · ${t.done} of ${t.rooms} rooms done`,
        detail: [
          stalled.length ? `stalled: ${stalled.map((r) => r.name).join(', ')}` : null,
          m.next ? `next: ${m.next.name} (${fmtCompact(m.next.moveEnergy)} energy)` : null,
          `${fmtCompact(t.energyLeft)} energy and ${fmtCompact(t.structuresLeft)} structures left`,
          m.pilot ? `pilot ${m.pilot.delta <= 0 ? '−' : '+'}${Math.abs(m.pilot.delta).toFixed(2)} CPU` : 'pilot not measured yet',
        ].filter(Boolean).join(' · '),
      };
    }
    if (v === 'growth') {
      const g = d.global?.gcl || {};
      const eta = s.gclEta.value;
      const boosts = s.factors.value.find((f) => f.key === 'boosts');
      const chem = d.global?.chem;
      return {
        status: s.tabStatus.value.growth.level,
        headline: eta?.msLeft
          ? `GCL ${(g.level || 0) + 1} in ${fmtDuration(eta.msLeft)}${eta.perHour ? `, at ${fmtCompact(eta.perHour)} progress an hour` : ''}`
          : `GCL ${g.level || 0}: measuring the rate`,
        detail: [
          boosts ? boosts.title.replace(/^Boosts:\s*/, '') : null,
          chem ? (chem.step ? `the chain is making ${chem.step}` : 'the chain is idle') : null,
        ].filter(Boolean).join(' · '),
        tiles: growthTiles.value,
      };
    }
    if (v === 'economy') {
      const e = s.energyTotal.value;
      const shortRooms = ownedRooms.value.filter((r) => r.policy === 'deficit' || r.policy === 'bootstrap').map((r) => r.name);
      const w = s.waste.value;
      return {
        status: s.tabStatus.value.economy.level,
        headline: e && e.in > 0
          ? `Stores ${(e.banked || 0) >= 0 ? 'gaining' : 'drawing down'} ${Math.abs(e.banked || 0).toFixed(0)} a tick; ${fmtPct(e.upgrade / e.in)} of income reaches controllers`
          : 'No energy flow reported yet',
        detail: [
          shortRooms.length ? `${shortRooms.join(', ')} in deficit or bootstrap` : 'every room has a buffer',
          s.underCap.value ? `${plural(s.underCap.value, 'RCL8 room')} held under the ${RCL8_CAP} cap` : null,
          w.energy.lost ? `${w.energy.lost.toFixed(0)} a tick lost${w.energy.potential ? ` (${fmtPct(w.energy.lost / w.energy.potential)})` : ''}` : null,
          s.creditInfo.value?.top ? `credits: most spent on ${s.creditInfo.value.top.label.toLowerCase()} (${fmtPct(s.creditInfo.value.top.share)})` : null,
        ].filter(Boolean).join(' · '),
        tiles: economyTiles.value,
      };
    }
    if (v === 'systems') {
      const cpu = s.avgCpu.value;
      const h = history.value;
      const b = Number(d.cpu?.bucket) || 0;
      const db = h.length > 1 ? (h.at(-1).cpu_bucket || 0) - (h[0].cpu_bucket || 0) : null;
      const w = s.waste.value;
      return {
        status: s.tabStatus.value.systems.level,
        headline: `CPU ${cpu.toFixed(1)} of ${s.cpuLimit.value}: ${Math.abs(s.cpuTarget.value - cpu).toFixed(1)} ${cpu <= s.cpuTarget.value ? 'under' : 'over'} the ${s.cpuTarget.value} target`,
        detail: [
          `bucket ${fmtCompact(b)}${db !== null && Math.abs(db) >= 50 ? ` (${db > 0 ? 'up' : 'down'} ${fmtCompact(Math.abs(db))} over ${range.value === 'all' ? 'all history' : range.value})` : ''}`,
          cpu > s.cpuTarget.value ? 'remote creeps stop spawning above the target' : null,
          cpu >= (d.cpu?.gates?.pixels || 17) ? `no pixels above ${d.cpu?.gates?.pixels || 17}` : null,
          w.measured && w.cpu.lost ? `${w.cpu.lost.toFixed(2)} CPU a tick lost` : null,
        ].filter(Boolean).join(' · '),
        tiles: systemsTiles.value,
      };
    }
    if (v === 'controls') {
      const a = s.advice.value;
      const changed = (d.global?.strategy?.changed || []).length;
      return {
        status: s.tabStatus.value.controls.level,
        headline: !d.global?.strategy ? 'Settings not reported yet' : a.length ? `${plural(a.length, 'setting change')} suggested` : 'The settings fit the colony',
        detail: a.length ? `${a[0].title}: ${a[0].why}` : changed ? `${plural(changed, 'setting')} off the default` : 'every setting at its default',
      };
    }
    return null;
  }

  // ── long views: their sections, each with its state where it has one ─────
  function sectionsFor(v) {
    const t = s.tabStatus.value;
    return ({
      rooms: [
        { id: 'sec-table', label: 'Every room', status: s.roomsStatus.value },
        { id: 'sec-explore', label: 'Map and trends' },
      ],
      growth: [
        { id: 'sec-gcl', label: 'GCL push' },
        { id: 'sec-chem', label: 'Boost chemistry', status: t.growth.level },
        { id: 'sec-power', label: 'Power' },
        { id: 'sec-colonies', label: 'Colonisation' },
      ],
      economy: [
        { id: 'sec-energy', label: 'Where the energy goes', status: s.energyStatus.value },
        { id: 'sec-waste-energy', label: 'Energy lost', status: s.wasteStatus.value === 'neutral' ? undefined : s.wasteStatus.value },
        { id: 'sec-credits', label: 'Credits', status: s.creditsLevel.value },
        { id: 'sec-minerals', label: 'Minerals', status: s.mineralList.value.some((m) => m.level === 'warning') ? 'warning' : undefined },
        { id: 'sec-policy', label: 'Room policy' },
        { id: 'sec-buffers', label: 'Buffers' },
        { id: 'sec-remote', label: 'Remote mining' },
        { id: 'sec-colony', label: 'Colony over time' },
      ],
      systems: [
        { id: 'sec-sysover', label: 'Overview' },
        { id: 'sec-cpu', label: 'CPU', status: s.cpuMeter.value.status },
        { id: 'sec-cpumap', label: 'CPU over time' },
        { id: 'sec-branches', label: 'By branch' },
        { id: 'sec-waste-cpu', label: 'CPU lost' },
        { id: 'sec-size', label: 'Size and cost' },
        { id: 'sec-intents', label: 'Intents and logic' },
        { id: 'sec-memory', label: 'Memory' },
      ],
      layout: [
        { id: 'sec-mig', label: 'Migration', status: t.layout.level },
        { id: 'sec-left', label: 'Left to move' },
        { id: 'sec-migtime', label: 'Over time' },
        { id: 'sec-map', label: 'Room map' },
      ],
    }[v] || []);
  }

  // ── what a folded section says in one line ────────────────────────────────
  const remoteActive = computed(() => Object.values(data.value?.global?.remote || {}).some((o) => o.active));
  const foldSummary = computed(() => {
    const g = data.value?.global || {};
    const chem = g.chem;
    const power = g.power;
    const exp = g.expansion;
    const remote = Object.values(g.remote || {});
    const paused = remote.filter((o) => !o.active).length;
    const ci = s.creditInfo.value;
    const minerals = s.mineralList.value;
    const w = s.waste.value;
    const worstUp = s.upgraderWorst.value;
    return {
      chem: chem ? `${chem.hub || ''}${chem.step ? ` making ${chem.step}` : ' idle'}` : '',
      power: power ? `GPL ${power.gpl?.level ?? 0}${power.buyStatus ? ` · ${power.buyStatus}` : ''}` : '',
      colonies: exp ? [exp.target ? `next ${exp.target}` : null, exp.colonies?.length ? plural(exp.colonies.length, 'young colony', 'young colonies') : null].filter(Boolean).join(' · ') : '',
      remote: remote.length ? `${remote.length - paused} active${paused ? `, ${paused} paused` : ''}` : 'none',
      credits: ci ? `net ${fmtSigned(ci.netDay ?? ci.net)}${ci.ticksADay ? '/day' : '/t'}${ci.top ? `, most on ${ci.top.short}` : ''}` : 'not reported yet',
      minerals: minerals.length ? `${minerals.filter((m) => m.miners > 0).length} of ${minerals.length} mined${minerals.some((m) => m.level === 'warning') ? `, ${minerals.filter((m) => m.level === 'warning').length} not working` : ''}` : '',
      upgraders: worstUp ? `least upgrading: ${worstUp.name} ${fmtPct(worstUp.t.upgradeShare)}` : '',
      memory: data.value?.memoryBytes ? `${fmtBytes(data.value.memoryBytes)}${Number.isFinite(data.value?.cpu?.overhead) ? ` · ${data.value.cpu.overhead.toFixed(1)} CPU a tick to write at end of tick` : ''}` : '',
      wasteEnergy: w.energy.potential ? `${w.energy.lost.toFixed(0)}/t, ${fmtPct(w.energy.lost / w.energy.potential)} of income` : `${w.energy.lost.toFixed(0)}/t`,
      wasteCpu: w.measured ? `${w.cpu.lost.toFixed(2)} CPU a tick` : 'not measured yet',
    };
  });
  const valueSummary = () => {
    const v = roomValue(rooms.value, roomSeries.value, data.value?.global?.energy?.rooms || {});
    const low = v.rows.filter((r) => r.level === 'warning');
    return v.colony.perCpu ? `${v.colony.perCpu.toFixed(1)} upgrading per CPU${low.length ? `; low: ${low.map((r) => r.name).join(', ')}` : ''}` : '';
  };

  // ── the tab previews: built for one tab when it is hovered ───────────────
  function previewFor(key) {
    const d = data.value;
    if (!d) return null;
    const t = s.tabStatus.value[key];
    const st = (x) => (x === 'neutral' ? 'good' : x);
    if (key === 'overview') {
      const items = s.needsYou.value;
      return {
        status: st(s.verdict.value.level), headline: s.verdict.value.headline,
        detail: items.slice(0, 3).map((a) => a.title).join(' · '),
        stats: s.forecastList.value.slice(0, 2).map((f) => ({ label: f.label, value: `in ${fmtDuration(f.inMs)}` })),
      };
    }
    const sum = summaryFor(key) || { headline: '', detail: '' };
    const e = s.energyTotal.value;
    const m = s.migration.value;
    const owned = ownedRooms.value;
    const stats = {
      rooms: [
        { label: 'Owned', value: `${owned.length} / ${d.global?.gcl?.level || '—'}` },
        { label: 'To look at', value: String(s.roomsFlagged.value) },
        { label: 'Banked', value: fmtCompact(owned.reduce((n, r) => n + storedEnergy(r), 0)) },
        { label: 'Value', value: valueSummary() || '—' },
      ],
      growth: [
        { label: 'GCL an hour', value: s.gclEta.value?.perHour ? fmtCompact(s.gclEta.value.perHour) : '—' },
        { label: 'Upgrading', value: e ? `${e.upgrade.toFixed(0)}/t` : '—' },
      ],
      economy: [
        { label: 'Income', value: e ? `${e.in.toFixed(0)}/t` : '—' },
        { label: 'To controllers', value: e && e.in ? fmtPct(e.upgrade / e.in) : '—' },
        { label: 'Energy lost', value: `${s.waste.value.energy.lost.toFixed(0)}/t` },
        { label: 'Credits', value: fmtCredits(d.global?.credits) },
      ],
      systems: [
        { label: 'CPU', value: `${s.avgCpu.value.toFixed(1)} / ${s.cpuLimit.value}` },
        { label: 'Bucket', value: fmtCompact(d.cpu?.bucket) },
        { label: 'Per creep', value: Number(d.cpuPerCreep || 0).toFixed(3) },
        { label: 'Creeps', value: fmtInt(d.totals?.creeps) },
      ],
      layout: [
        { label: 'Done', value: `${m.totals.done} / ${m.totals.rooms}` },
        { label: 'Rebuilding', value: String(m.rooms.filter((r) => r.active).length) },
      ],
      controls: [
        { label: 'Suggested', value: String(s.advice.value.length) },
        { label: 'Preset', value: d.global?.strategy?.preset || '—' },
      ],
    }[key] || [];
    return { status: st(t?.level || 'good'), headline: sum.headline, detail: sum.detail, stats };
  }

  const limitSummary = computed(() => {
    const top = s.factors.value[0];
    return top && top.stake >= 1 ? `${top.title} (~${Math.round(top.stake)} a tick)` : 'nothing limiting';
  });
  const forecastSummary = computed(() => {
    const f = s.forecastList.value[0];
    return f ? `${f.label} in ${fmtDuration(f.inMs)}${s.forecastList.value.length > 1 ? ` · ${s.forecastList.value.length - 1} more` : ''}` : 'nothing forecast';
  });
  const changesSummary = computed(() => [
    s.changeList.value.length ? `${s.changeList.value.length} since you last looked` : null,
    s.unusualList.value.length ? `${s.unusualList.value.length} unusual now` : null,
  ].filter(Boolean).join(' · '));

  return {
    summaryFor, sectionsFor, foldSummary, remoteActive, previewFor, valueSummary,
    limitSummary, forecastSummary, changesSummary, worst,
  };
}
