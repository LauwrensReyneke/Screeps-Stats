// api/stats.js — Vercel Serverless Function
// Reads Memory.stats from the Screeps memory-segment API (segment 0).
// Endpoint: GET /api/user/memory-segment?segment=0&shard=<shard>
// Auth:     Authorization: Bearer <SCREEPS_TOKEN>
//
// Persists each successful snapshot to SQLite stored in Vercel Blob.
// Token is read from env vars and never exposed to the browser.

import { persistSnapshot, queryLatestSnapshot } from './_db.js';

const CACHE_HEADER = 's-maxage=2, stale-while-revalidate=8';
const SEGMENT = 0;
const MIN_UPSTREAM_INTERVAL_MS = 60_000;

// In-memory per-instance cache to reduce upstream rate-limit pressure.
let cachedSnapshot = null;
let lastUpstreamFetchAt = 0;

function safeError(message) {
  return { error: message };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isPayloadLoggingEnabled(req) {
  return process.env.DEBUG_STATS_LOG === '1' || req.query?.log === '1';
}

function shouldBypassCache(req) {
  return req.query?.force === '1' || req.query?.log === '1';
}

function num(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeRoleMap(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).map(([role, count]) => [role, num(count, 0)])
  );
}

function summarizePayload(segmentData, normalized, shard) {
  const raw = segmentData && typeof segmentData === 'object' ? segmentData : {};
  const stats = raw.stats && typeof raw.stats === 'object' ? raw.stats : raw;
  const rawRooms = stats.rooms && typeof stats.rooms === 'object' ? stats.rooms : {};
  const roomNames = Array.isArray(rawRooms)
    ? rawRooms.slice(0, 5).map((r) => r?.name || r?.roomName || 'unknown')
    : Object.keys(rawRooms).slice(0, 5);

  return {
    shard,
    topLevelKeys: Object.keys(raw).slice(0, 20),
    statsKeys: Object.keys(stats || {}).slice(0, 20),
    tick: normalized?.tick ?? 0,
    cpu: normalized?.cpu ?? {},
    totals: normalized?.totals ?? {},
    globalKeys: Object.keys(normalized?.global || {}),
    phaseCount: normalized?.phases?.length ?? 0,
    roomCount: normalized?.rooms?.length ?? 0,
    roomSamples: roomNames,
  };
}

function normalizeStats(raw, fallbackShard) {
  const safeRaw = raw && typeof raw === 'object' ? raw : {};
  const stats = safeRaw.stats || safeRaw;

  const tick = num(stats.tick ?? safeRaw.tick, 0);

  const rawCpu = stats.cpu || safeRaw.cpu || {};
  const cpu = {
    used:   num(rawCpu.used, 0),
    limit:  num(rawCpu.limit, 0),
    bucket: num(rawCpu.bucket, 0),
    start:  num(rawCpu.start ?? rawCpu.used, 0),
    // The bot's 100-tick average: what its CPU gates read.
    avg:    rawCpu.avg === null || rawCpu.avg === undefined ? null : num(rawCpu.avg, 0),
    // End-of-tick CPU the loop's own sample misses, learned from the bucket (bot lib.cpu).
    overhead: rawCpu.overhead === null || rawCpu.overhead === undefined ? null : num(rawCpu.overhead, 0),
  };
  // The gates themselves: pixels below `pixels`, remote operations start below
  // `remoteAdd` and spawn below `remoteSpawn` (bot main.js).
  if (rawCpu.gates && typeof rawCpu.gates === 'object') {
    cpu.gates = {};
    // ...Now: the lines in force, raised by 1 while the bucket is full (bot REM-06).
    for (const k of ['pixels', 'remoteAdd', 'remoteSpawn', 'remoteAddNow', 'remoteSpawnNow']) {
      if (rawCpu.gates[k] !== undefined) cpu.gates[k] = num(rawCpu.gates[k], 0);
    }
  }

  const rawPhases = stats.phases || safeRaw.phases || {};
  const phases = Array.isArray(rawPhases)
    ? rawPhases.map((p) => ({
        name: p?.name || 'unknown',
        duration: num(p?.duration, 0),
      }))
    : Object.entries(rawPhases).map(([name, duration]) => ({
        name,
        duration: num(duration, 0),
      }));

  const rawRooms = stats.rooms || safeRaw.rooms || {};
  const rooms = Array.isArray(rawRooms)
    ? rawRooms.map((r) => normalizeRoom(r, fallbackShard))
    : Object.entries(rawRooms).map(([name, data]) =>
        normalizeRoom({ name, ...data }, fallbackShard)
      );

  const rawGlobal = stats.global || safeRaw.global || {};
  const rawGcl = rawGlobal.gcl || {};
  const global = {
    gcl: {
      level: num(rawGcl.level, 0),
      progress: num(rawGcl.progress, 0),
      progressTotal: num(rawGcl.progressTotal, 0),
    },
    credits: num(rawGlobal.credits, 0),
  };

  if (rawGlobal.pixels !== undefined) global.pixels = num(rawGlobal.pixels, 0);
  if (rawGlobal.market && typeof rawGlobal.market === 'object') {
    global.market = {
      energySpent: num(rawGlobal.market.energySpent, 0),
      energyBudget: num(rawGlobal.market.energyBudget, 0),
      boostSpent: num(rawGlobal.market.boostSpent, 0),
      boostBudget: num(rawGlobal.market.boostBudget, 0),
      energyBuyStatus: typeof rawGlobal.market.energyBuyStatus === 'string' ? rawGlobal.market.energyBuyStatus : null,
      boostBuyStatus: typeof rawGlobal.market.boostBuyStatus === 'string' ? rawGlobal.market.boostBuyStatus : null,
    };
  }

  // Boost chemistry (bot lib.chem): { hub, step, target, stock: { resource: amount } }.
  if (rawGlobal.chem && typeof rawGlobal.chem === 'object' && typeof rawGlobal.chem.hub === 'string') {
    const stock = {};
    for (const [k, v] of Object.entries(rawGlobal.chem.stock || {})) stock[k] = num(v, 0);
    const c = rawGlobal.chem;
    const made = {};
    for (const [k, v] of Object.entries(c.made || {})) made[k] = num(v, 0);
    const optNum = (v) => (v === null || v === undefined ? null : num(v, 0));
    const labs = c.labs && typeof c.labs === 'object' ? {
      inputs: Array.isArray(c.labs.inputs) ? c.labs.inputs.map((x) => ({
        want: typeof x.want === 'string' ? x.want : null,
        held: typeof x.held === 'string' ? x.held : null,
        amount: num(x.amount, 0),
      })) : [],
      outputs: num(c.labs.outputs, 0),
      reacting: num(c.labs.reacting, 0),
      holding: num(c.labs.holding, 0),
      blocker: typeof c.labs.blocker === 'string' ? c.labs.blocker : null,
    } : null;
    global.chem = {
      hub: c.hub,
      step: typeof c.step === 'string' ? c.step : null,
      stepInputs: Array.isArray(c.stepInputs) ? c.stepInputs.filter((x) => typeof x === 'string') : null,
      stepSince: optNum(c.stepSince),
      target: num(c.target, 0),
      stepTarget: num(c.stepTarget, 0),
      stock,
      made,
      rate: optNum(c.rate),
      reactionsLeft: optNum(c.reactionsLeft),
      etaTicks: optNum(c.etaTicks),
      possible: optNum(c.possible),
      limit: typeof c.limit === 'string' ? c.limit : null,
      labs,
      buyStatus: typeof c.buyStatus === 'string' ? c.buyStatus : null,
      hubStock: c.hubStock && typeof c.hubStock === 'object'
        ? Object.fromEntries(Object.entries(c.hubStock).map(([k, v]) => [k, num(v, 0)])) : null,
      shipping: typeof c.shipping === 'string' ? c.shipping : null,
      // GH finished as GH2O (L scarce) or shipped as GH (lab time scarce), bot CHEM-20.
      finishing: typeof c.finishing === 'boolean' ? c.finishing : null,
      roomsShort: optNum(c.roomsShort),
      // G batch size and where the labs' time went (bot CHEM-24): shares per state.
      gBatch: optNum(c.gBatch),
      labTime: c.labTime && typeof c.labTime === 'object' ? {
        ticks: num(c.labTime.ticks, 0),
        hub: Object.fromEntries(Object.entries(c.labTime.hub || {}).map(([k, v]) => [k, num(v, 0)])),
        sat: Object.fromEntries(Object.entries(c.labTime.sat || {}).map(([k, v]) => [k, num(v, 0)])),
        line: Object.fromEntries(Object.entries(c.labTime.line || {}).map(([k, v]) => [k, num(v, 0)])),
      } : null,
      // The second G/GH line's room (bot CHEM-26), or null.
      line: typeof c.line === 'string' ? c.line : null,
      satellites: Array.isArray(c.satellites) ? c.satellites
        .filter((x) => x && typeof x.room === 'string')
        .map((x) => ({ room: x.room, step: typeof x.step === 'string' ? x.step : null, since: optNum(x.since), line: x.line === true })) : [],
    };
  }

  // Boosted rooms RCL8 surplus is shipped to (bot lib.terminals): [{ room, gain }].
  if (Array.isArray(rawGlobal.gclExport)) {
    global.gclExport = rawGlobal.gclExport
      .filter((e) => e && typeof e.room === 'string')
      .map((e) => ({ room: e.room, gain: num(e.gain, 0) }));
  }

  // Remote mining operations (bot lib.remote): { room: {home, active, judged, epc, energy, spent, cpu, window, trip, reserved} }.
  if (rawGlobal.remote && typeof rawGlobal.remote === 'object') {
    global.remote = {};
    for (const [name, o] of Object.entries(rawGlobal.remote)) {
      if (!o || typeof o !== 'object') continue;
      global.remote[name] = {
        home: typeof o.home === 'string' ? o.home : null,
        active: o.active !== false,
        judged: !!o.judged,
        epc: o.epc === null || o.epc === undefined ? null : num(o.epc, 0),
        energy: num(o.energy, 0),
        spent: num(o.spent, 0),
        cpu: num(o.cpu, 0),
        window: num(o.window, 0),
        trip: num(o.trip, 0),
        reserved: !!o.reserved,
        pausedFor: num(o.pausedFor, 0),
        strikes: num(o.strikes, 0),
      };
    }
  }

  // Power: GPL, prices, processing and the operator power creep (bot lib.power, PWR-01).
  if (rawGlobal.power && typeof rawGlobal.power === 'object') {
    const p = rawGlobal.power;
    const optNumP = (v) => (v === null || v === undefined ? null : num(v, 0));
    const c = p.creep && typeof p.creep === 'object' ? p.creep : {};
    global.power = {
      gpl: { level: num(p.gpl?.level, 0), progress: num(p.gpl?.progress, 0), progressTotal: num(p.gpl?.progressTotal, 0) },
      target: num(p.target, 0),
      price: { power: optNumP(p.price?.power), ops: optNumP(p.price?.ops) },
      held: { power: num(p.held?.power, 0), ops: num(p.held?.ops, 0) },
      spawn: typeof p.spawn === 'string' ? p.spawn : null,
      processEvery: num(p.processEvery, 0),
      processed: num(p.processed, 0),
      lastProcessed: optNumP(p.lastProcessed),
      buyStatus: typeof p.buyStatus === 'string' ? p.buyStatus : null,
      creep: {
        name: typeof c.name === 'string' ? c.name : null,
        level: num(c.level, 0),
        powers: c.powers && typeof c.powers === 'object' ? Object.fromEntries(Object.entries(c.powers).map(([k, v]) => [k, num(v, 0)])) : {},
        spawned: !!c.spawned,
        ticksToLive: optNumP(c.ticksToLive),
        ops: num(c.ops, 0),
        room: typeof c.room === 'string' ? c.room : null,
        freeLevels: num(c.freeLevels, 0),
      },
    };
  }

  // Memory by key, measured every 1,000 ticks (bot lib.report memoryBreakdown).
  // The colonisation pipeline (bot lib.expansion, EXP-02).
  if (rawGlobal.expansion && typeof rawGlobal.expansion === 'object') {
    const x = rawGlobal.expansion;
    const optNum = (v) => (v === null || v === undefined ? null : num(v, 0));
    global.expansion = {
      target: typeof x.target === 'string' ? x.target : null,
      targets: Array.isArray(x.targets) ? x.targets.filter((t) => typeof t === 'string') : [],
      freeSlots: num(x.freeSlots, 0),
      gclEtaTicks: optNum(x.gclEtaTicks),
      claimLead: num(x.claimLead, 0),
      claimers: num(x.claimers, 0),
      colonies: Array.isArray(x.colonies) ? x.colonies.filter((c) => c && typeof c.room === 'string').map((c) => ({
        room: c.room, rcl: num(c.rcl, 0), progress: optNum(c.progress),
        seen: optNum(c.seen), spawn: optNum(c.spawn), storage: optNum(c.storage), terminal: optNum(c.terminal),
        rclAt: c.rclAt && typeof c.rclAt === 'object' ? Object.fromEntries(Object.entries(c.rclAt).map(([k, v]) => [k, num(v, 0)])) : {},
        couriers: num(c.couriers, 0), sponsor: typeof c.sponsor === 'string' ? c.sponsor : null,
      })) : [],
    };
  }

  // The modular rebuild rollout (bot lib.rebuild, LAY-04).
  if (rawGlobal.layout && typeof rawGlobal.layout === 'object') {
    const l = rawGlobal.layout;
    global.layout = {
      auto: Boolean(l.auto),
      wave: num(l.wave, 1),
      paused: Boolean(l.paused),
      planning: typeof l.planning === 'string' ? l.planning : null,
    };
  }

  // The bot's watchdog findings (lib.watchdog, ECO-31): [{ room, code, detail, ticks }].
  if (Array.isArray(rawGlobal.watchdog)) {
    global.watchdog = rawGlobal.watchdog
      .filter((f) => f && typeof f.room === 'string' && typeof f.code === 'string')
      .map((f) => ({ room: f.room, code: f.code, detail: typeof f.detail === 'string' ? f.detail : '', ticks: num(f.ticks, 0) }));
  }

  // Creep CPU by role and branch, and phase averages (bot lib.profile, CPU-19).
  if (rawGlobal.profile && typeof rawGlobal.profile === 'object') {
    const pr = rawGlobal.profile;
    global.profile = {
      ticks: num(pr.ticks, 0),
      phases: Object.fromEntries(Object.entries(pr.phases || {}).map(([k, v]) => [k, num(v, 0)])),
      top: Array.isArray(pr.top) ? pr.top.filter((x) => x && typeof x.key === 'string')
        .map((x) => ({ key: x.key, perTick: num(x.perTick, 0), perRun: num(x.perRun, 0), runs: num(x.runs, 0),
          intentsPerRun: num(x.intentsPerRun, 0), logicPerRun: num(x.logicPerRun, 0) })) : [],
      // Per role: actions, shared room cost and own logic a tick (bot CPU-27).
      accounting: Array.isArray(pr.accounting) ? pr.accounting.filter((x) => x && typeof x.role === 'string')
        .map((x) => ({ role: x.role, runs: num(x.runs, 0), cpu: num(x.cpu, 0), intents: num(x.intents, 0),
          shared: num(x.shared, 0), logic: num(x.logic, 0), logicPerRun: num(x.logicPerRun, 0),
          intentsPerRun: num(x.intentsPerRun, 0) })) : [],
      lorryRooms: Object.fromEntries(Object.entries(pr.lorryRooms || {}).map(([room, rows]) => [room,
        (Array.isArray(rows) ? rows : []).filter((x) => x && typeof x.label === 'string')
          .map((x) => ({ label: x.label, share: num(x.share, 0), perRun: num(x.perRun, 0) }))])),
    };
  }

  // Which deploy is live (bot CPU-32): its commit, subject and deploy time,
  // and the tick this global was loaded (a deploy, or the server's reset).
  if (rawGlobal.build && typeof rawGlobal.build === 'object') {
    const b = rawGlobal.build;
    global.build = {
      sha: typeof b.sha === 'string' ? b.sha.slice(0, 12) : null,
      subject: typeof b.subject === 'string' ? b.subject.slice(0, 160) : null,
      at: num(b.at, 0) || null,
      loaded: num(b.loaded, 0) || null,
    };
  }

  // The strategy settings in force (bot lib.strategy, OPS-01).
  if (rawGlobal.strategy && typeof rawGlobal.strategy === 'object' && rawGlobal.strategy.values) {
    const st = rawGlobal.strategy;
    const val = (v) => (typeof v === 'boolean' || v === null ? v : Number.isFinite(Number(v)) ? Number(v) : null);
    global.strategy = {
      values: Object.fromEntries(Object.entries(st.values).filter(([k]) => /^[a-zA-Z]+$/.test(k)).map(([k, v]) => [k, val(v)])),
      changed: Array.isArray(st.changed) ? st.changed.filter((k) => typeof k === 'string') : [],
      preset: typeof st.preset === 'string' ? st.preset : null,
      at: Number.isFinite(Number(st.at)) && st.at !== null ? Number(st.at) : null,
      last: typeof st.last === 'string' ? st.last : null,
    };
  }

  // Credits a tick by what bought or sold them (bot lib.credits, ECO-45).
  if (rawGlobal.creditFlow && typeof rawGlobal.creditFlow === 'object') {
    const c = rawGlobal.creditFlow;
    global.creditFlow = {
      energyBuy: num(c.energyBuy, 0), boostBuy: num(c.boostBuy, 0), powerBuy: num(c.powerBuy, 0), otherBuy: num(c.otherBuy, 0),
      sales: num(c.sales, 0), other: num(c.other, 0), net: num(c.net, 0),
      sold: Object.fromEntries(Object.entries(c.sold || {}).filter(([k]) => typeof k === 'string').map(([k, v]) => [k, num(v, 0)])),
      samples: num(c.samples, 0), missed: Boolean(c.missed),
    };
  }

  // What the colony loses that the ledger does not name (bot lib.waste, ECO-37).
  if (rawGlobal.waste && typeof rawGlobal.waste === 'object') {
    const w = rawGlobal.waste;
    const early = w.early && typeof w.early === 'object' ? w.early : {};
    global.waste = {
      ticks: num(w.ticks, 0),
      cpuOverflow: num(w.cpuOverflow, 0),
      early: {
        creeps: num(early.creeps, 0),
        energy: num(early.energy, 0),
        roles: Object.fromEntries(Object.entries(early.roles || {}).map(([k, v]) => [k, num(v, 0)])),
      },
      idle: Object.fromEntries(Object.entries(w.idle && typeof w.idle === 'object' ? w.idle : {})
        .filter(([, v]) => v && typeof v === 'object')
        .map(([k, v]) => [k, { runs: num(v.runs, 0), idle: num(v.idle, 0), idleCpu: num(v.idleCpu, 0) }])),
    };
  }

  if (rawGlobal.memory && typeof rawGlobal.memory === 'object' && Array.isArray(rawGlobal.memory.keys)) {
    const m = rawGlobal.memory;
    global.memory = {
      t: num(m.t, 0),
      total: num(m.total, 0),
      keys: m.keys.filter((k) => k && typeof k.key === 'string').map((k) => ({
        key: k.key,
        bytes: num(k.bytes, 0),
        entries: num(k.entries, 0),
        top: Array.isArray(k.top) ? k.top.filter((t) => t && typeof t.key === 'string').map((t) => ({
          key: t.key,
          bytes: num(t.bytes, 0),
          // The entry's largest fields (bot 2026-12-14).
          fields: Array.isArray(t.fields) ? t.fields.filter((f) => f && typeof f.key === 'string').map((f) => ({ key: f.key, bytes: num(f.bytes, 0) })) : [],
        })) : [],
      })),
    };
  }

  // Energy ledger (bot lib.ledger): per-tick flows, { total: {field: n}, rooms: { room: {field: n} } }.
  if (rawGlobal.energy && typeof rawGlobal.energy === 'object') {
    const flows = (o) => {
      const out = {};
      for (const [k, v] of Object.entries(o || {})) out[k] = num(v, 0);
      return out;
    };
    const rooms = {};
    for (const [name, o] of Object.entries(rawGlobal.energy.rooms || {})) {
      if (o && typeof o === 'object') rooms[name] = flows(o);
    }
    global.energy = { total: flows(rawGlobal.energy.total), rooms };
  }

  const totals = {
    creeps: num(stats.creepCount ?? safeRaw.creepCount, rooms.reduce((sum, r) => sum + num(r.creeps, 0), 0)),
    rooms: num(stats.roomCount ?? safeRaw.roomCount, rooms.length),
    ownedRooms: rooms.filter((r) => r.owned).length,
  };

  // Per-role CPU as the bot measures it on stats ticks: { role: {count, cpu, cpuPer} }.
  const roles = normalizeRoleCpu(stats.roles || safeRaw.roles);

  return {
    tick,
    cpu,
    phases,
    roles,
    cpuPerCreep: num(stats.cpuPerCreep ?? safeRaw.cpuPerCreep, 0),
    memoryBytes: num(stats.memoryBytes ?? safeRaw.memoryBytes, 0),
    rooms,
    totals,
    global,
    ts: Date.now(),
  };
}

function normalizeRoleCpu(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out = {};
  for (const [role, entry] of Object.entries(value)) {
    if (!entry || typeof entry !== 'object') continue;
    const count = num(entry.count, 0);
    const cpu = num(entry.cpu, 0);
    out[role] = { count, cpu, cpuPer: num(entry.cpuPer, count ? cpu / count : 0) };
  }
  return out;
}

// CPU phases the bot attributes to a room (main.js addRoomCpu). `creeps` is
// CPU here only when the payload also carries `creepCount`; older payloads used
// `creeps` for the head count.
const ROOM_CPU_KEYS = ['creeps', 'spawns', 'defense', 'towers', 'links', 'labs', 'planner'];

function normalizeRoomCpu(r) {
  const out = {};
  let total = 0;
  for (const key of ROOM_CPU_KEYS) {
    if (key === 'creeps' && r.creepCount === undefined) continue;
    const v = Number(r[key]);
    if (!Number.isFinite(v)) continue;
    out[key] = v;
    total += v;
  }
  return { cpu: out, cpuTotal: Math.round(total * 1000) / 1000 };
}

function firstFinite(...values) {
  for (const value of values) {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

function normalizeRoom(r, fallbackShard) {
  const { cpu, cpuTotal } = normalizeRoomCpu(r);
  return {
    owned:                   r.owned === undefined ? num(r.rcl ?? r.level, 0) > 0 : Boolean(r.owned),
    safeMode:                num(r.safeMode, 0),
    safeModeAvailable:       num(r.safeModeAvailable, 0),
    hostileOffence:          num(r.hostileOffence, 0),
    distress:                Array.isArray(r.distress) ? r.distress.map(String) : [],
    towerCount:              num(r.towerCount, 0),
    towerEnergy:             num(r.towerEnergy, 0),
    policy:                  typeof r.policy === 'string' ? r.policy : null,
    gclFocus:                Boolean(r.gclFocus),
    // Energy budget (bot lib.budget, ECO-30): what the room may spend upgrading.
    budget:                  r.budget && typeof r.budget === 'object' ? {
      allowance: num(r.budget.allowance, 0), income: num(r.budget.income, 0), upkeep: num(r.budget.upkeep, 0),
      bank: num(r.budget.bank, 0), target: num(r.budget.target, 0), adjust: num(r.budget.adjust, 0),
    } : null,
    // The room against its modular plan and its rebuild stage (bot
    // lib.empireAudit, lib.rebuild: LAY-03/04); null until planned.
    layout:                  r.layout && typeof r.layout === 'object' ? (() => {
      const l = r.layout;
      const opt = (v) => (v === null || v === undefined ? null : num(v, 0));
      const str = (v) => (typeof v === 'string' ? v : null);
      return {
        stage: str(l.stage) || 'idle', phase: str(l.phase), paused: Boolean(l.paused),
        note: str(l.note), manual: str(l.manual), modular: Boolean(l.modular), plan: str(l.plan) || 'pending',
        score: opt(l.score), moving: opt(l.moving), moveEnergy: opt(l.moveEnergy),
        blocked: opt(l.blocked), isolated: opt(l.isolated), internalRamparts: opt(l.internalRamparts),
        recoverEnergy: opt(l.recoverEnergy), recoverCpu: opt(l.recoverCpu),
        cpuBefore: opt(l.cpuBefore), cpuNow: opt(l.cpuNow), crewNow: opt(l.crewNow),
        bank: opt(l.bank),
        phases: l.phases && typeof l.phases === 'object' ? Object.fromEntries(Object.entries(l.phases).map(([k, v]) => [k, num(v, 0)])) : null,
        planStats: l.planStats && typeof l.planStats === 'object' ? {
          towerMin: opt(l.planStats.towerMin), ramparts: opt(l.planStats.ramparts), labWalk: opt(l.planStats.labWalk),
          extensions: opt(l.planStats.extensions), moveCost: opt(l.planStats.moveCost), v: opt(l.planStats.v),
        } : null,
        issues: Array.isArray(l.issues) ? l.issues.map(String) : [],
      };
    })() : null,
    upgradePerTick:          num(r.upgradePerTick, 0),
    // Upgrade boosts: upgrader WORK, how much of it is boosted, compound on hand.
    upgradeWork:             num(r.upgradeWork, 0),
    boostedWork:             num(r.boostedWork, 0),
    boostStock:              num(r.boostStock, 0),
    boostLab:                Boolean(r.boostLab),
    cpu,
    cpuTotal,
    name:                    r.name || r.roomName || 'unknown',
    shard:                   r.shard || fallbackShard || 'unknown',
    rcl:                     num(r.rcl ?? r.level ?? r.controller?.level, 0),
    energy:                  num(r.energyAvailable ?? r.energy, 0),
    energyCapacity:          num(r.energyCapacityAvailable ?? r.energyCapacity, 0),
    creeps:                  num(r.creepCount ?? r.creepsCount ?? (r.creepCount === undefined ? r.creeps : 0), 0),
    spawns:                  num(r.spawnCount ?? r.spawnsCount ?? r.spawns, 0),
    creepsByRole:            normalizeRoleMap(r.creepsByRole),
    controllerProgress:      num(r.controllerProgress ?? r.controller?.progress, 0),
    controllerProgressTotal: num(r.controllerProgressTotal ?? r.controller?.progressTotal, 0),
    ticksToDowngrade:        num(r.ticksToDowngrade ?? r.controller?.ticksToDowngrade, 0),
    storageEnergy:           firstFinite(r.storageEnergy, r.storage?.energy, r.storage?.store?.energy),
    terminalEnergy:          firstFinite(r.terminalEnergy, r.terminal?.energy, r.terminal?.store?.energy),
    hostiles:                num(r.hostiles, 0),
    // Waste inputs (bot lib.waste, ECO-37); null from a bot before them.
    sources:                 optNum(r.sources),
    harvestCap:              optNum(r.harvestCap),
    dropped:                 optNum(r.dropped),
    decay:                   optNum(r.decay),
    // Share of spawn-ticks spent spawning, and upgraders by what they did on
    // an average tick (bot lib.activity, ECO-45); null from a bot before them.
    spawnBusy:               optNum(r.spawnBusy),
    upgraders:               r.upgraders && typeof r.upgraders === 'object'
      ? Object.fromEntries(Object.entries(r.upgraders).filter(([k]) => /^[a-z]+$/.test(k)).map(([k, v]) => [k, num(v, 0)]))
      : null,
    // The room's mineral: left in it, held, kept before selling, extractor (ECO-45).
    mineral:                 r.mineral && typeof r.mineral === 'object' && typeof r.mineral.type === 'string' ? {
      type: r.mineral.type, amount: num(r.mineral.amount, 0), regen: num(r.mineral.regen, 0),
      stock: num(r.mineral.stock, 0), keep: optNum(r.mineral.keep), extractor: Boolean(r.mineral.extractor),
      wanted: typeof r.mineral.wanted === 'boolean' ? r.mineral.wanted : null,
    } : null,
  };
}

function optNum(v) {
  return v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v);
}

export default async function handler(req, res) {
  const token   = (process.env.SCREEPS_TOKEN || '').trim();
  const baseUrl = (process.env.SCREEPS_API_BASE_URL || 'https://screeps.com').replace(/\/$/, '');
  const shard   = process.env.SCREEPS_SHARD || 'shard0';

  if (!token) {
    console.error('[api/stats] SCREEPS_TOKEN env var is not set');
    res.status(502).json(safeError('Server configuration error: missing credentials'));
    return;
  }

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  // ── Fetch memory segment ────────────────────────────────────────────────
  // Readable via:
  //   GET https://screeps.com/api/user/memory-segment?segment=0&shard=<shard>
  //   Authorization: Bearer <SCREEPS_TOKEN>
  const endpoint = `${baseUrl}/api/user/memory-segment?segment=${SEGMENT}&shard=${encodeURIComponent(shard)}`;

  // Serve recent cached data to avoid hammering upstream when the frontend polls every 2s.
  const now = Date.now();
  if (!shouldBypassCache(req) && cachedSnapshot && now - lastUpstreamFetchAt < MIN_UPSTREAM_INTERVAL_MS) {
    res.setHeader('Cache-Control', CACHE_HEADER);
    res.status(200).json(cachedSnapshot);
    return;
  }

  let upstream;
  const authAttempts = [
    {
      name: 'bearer',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    },
    {
      name: 'x-token',
      headers: {
        'X-Token': token,
        Accept: 'application/json',
      },
    },
    {
      name: 'x-token-username',
      headers: {
        'X-Token': token,
        'X-Username': token,
        Accept: 'application/json',
      },
    },
  ];

  try {
    for (const attempt of authAttempts) {
      upstream = await fetch(endpoint, {
        headers: attempt.headers,
        signal: AbortSignal.timeout(8000),
      });
      // Retry with another auth mode only for 401 responses.
      if (upstream.status !== 401) break;
    }
  } catch (err) {
    const msg = err.name === 'TimeoutError' ? 'Upstream timeout' : 'Upstream unreachable';
    console.error('[api/stats] fetch error:', err.name);
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json(safeError(msg));
    return;
  }

  if (upstream?.status === 401) {
    console.error('[api/stats] upstream unauthorized (401) after trying all auth header modes');
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json(safeError('Upstream returned 401 (check token/scopes)'));
    return;
  }

  if (upstream?.status === 429) {
    const retryAfterHeader = upstream.headers.get('retry-after');
    const retryAfterSec = Number(retryAfterHeader);
    if (Number.isFinite(retryAfterSec) && retryAfterSec > 0 && retryAfterSec <= 5) {
      await sleep(retryAfterSec * 1000);
      try {
        upstream = await fetch(endpoint, {
          headers: authAttempts[0].headers,
          signal: AbortSignal.timeout(8000),
        });
      } catch {
        // Fall through to cache/error handling below.
      }
    }
  }

  if (upstream?.status === 429) {
    console.warn('[api/stats] upstream rate-limited (429)');
    if (cachedSnapshot) {
      // Gracefully degrade by returning the last known in-memory snapshot.
      res.setHeader('Cache-Control', CACHE_HEADER);
      res.setHeader('Warning', '199 - Upstream rate-limited, serving cached stats');
      res.status(200).json(cachedSnapshot);
      return;
    }

    // Cold-start fallback: try latest persisted snapshot from SQLite/Blob.
    try {
      const persisted = await queryLatestSnapshot();
      if (persisted) {
        cachedSnapshot = persisted;
        lastUpstreamFetchAt = Date.now();
        res.setHeader('Cache-Control', CACHE_HEADER);
        res.setHeader('Warning', '199 - Upstream rate-limited, serving persisted stats');
        res.status(200).json(persisted);
        return;
      }
    } catch (err) {
      console.error('[api/stats] persisted fallback error:', err.message);
    }

    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json(safeError('Upstream rate-limited (429)'));
    return;
  }

  if (!upstream?.ok) {
    console.error('[api/stats] upstream HTTP error:', upstream?.status);
    if (cachedSnapshot) {
      res.setHeader('Cache-Control', CACHE_HEADER);
      res.setHeader('Warning', `199 - Upstream ${upstream?.status}, serving cached stats`);
      res.status(200).json(cachedSnapshot);
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json(safeError(`Upstream returned ${upstream?.status || 'unknown'}`));
    return;
  }

  let body;
  try {
    body = await upstream.json();
  } catch {
    console.error('[api/stats] failed to parse upstream JSON');
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json(safeError('Invalid response from upstream'));
    return;
  }

  // Screeps API wraps the segment: { ok: 1, data: "<json string>" }
  if (!body || body.ok !== 1) {
    console.error('[api/stats] upstream ok != 1, error:', body?.error);
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json(safeError('Upstream rejected request'));
    return;
  }

  // ── Parse segment data ──────────────────────────────────────────────────
  let segmentData;
  try {
    // body.data is the raw Memory segment content (often a JSON string).
    if (typeof body.data === 'string') {
      segmentData = body.data.trim() ? JSON.parse(body.data) : {};
    } else if (body.data && typeof body.data === 'object') {
      segmentData = body.data;
    } else {
      // Empty segment (null/undefined) — treat as empty stats instead of crashing.
      segmentData = {};
    }
  } catch {
    console.error('[api/stats] failed to parse segment data as JSON');
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json(safeError('Segment data is not valid JSON'));
    return;
  }

  // ── Normalize ───────────────────────────────────────────────────────────
  let normalized;
  try {
    normalized = normalizeStats(segmentData, shard);
  } catch (err) {
    console.error('[api/stats] normalization error:', err.message);
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json(safeError('Failed to process stats data'));
    return;
  }

  if (isPayloadLoggingEnabled(req)) {
    const summary = summarizePayload(segmentData, normalized, shard);
    const preview = JSON.stringify(segmentData).slice(0, 1200);
    console.log('[api/stats] payload summary:', JSON.stringify(summary));
    console.log('[api/stats] payload preview:', preview);
  }

  // ── Persist to SQLite (fire-and-forget — don't block the response) ──
  // Locally: writes to data/screeps-history.db
  // Vercel:  writes to Vercel Blob (BLOB_READ_WRITE_TOKEN required)
  persistSnapshot(normalized).catch((err) =>
    console.error('[api/stats] persist error:', err.message)
  );

  cachedSnapshot = normalized;
  lastUpstreamFetchAt = Date.now();

  res.setHeader('Cache-Control', CACHE_HEADER);
  res.status(200).json(normalized);
}
