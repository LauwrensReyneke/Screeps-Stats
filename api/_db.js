// api/_db.js — Shared SQLite helper
//
// LOCAL mode  (no BLOB_READ_WRITE_TOKEN):
//   SQLite file lives at <project-root>/data/screeps-history.db
//   Reads and writes happen directly.
//
// VERCEL mode (BLOB_READ_WRITE_TOKEN set):
//   SQLite is stored as a single blob in Vercel Blob Storage.

import Database from 'better-sqlite3';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { mkdirSync, existsSync, writeFileSync, readFileSync } from 'fs';
import { tmpdir } from 'os';

const __dirname = dirname(fileURLToPath(import.meta.url));
const LOCAL_DB_DIR = join(__dirname, '..', 'data');
const LOCAL_DB_PATH = join(LOCAL_DB_DIR, 'screeps-history.db');
const BLOB_TMP_PATH = join(tmpdir(), 'screeps-history.db');
const BLOB_KEY = 'screeps-stats/history.db';

function isVercel() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

function hasColumn(db, table, column) {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all();
  return rows.some((r) => r.name === column);
}

function ensureColumn(db, table, definition) {
  const [name] = definition.split(' ');
  if (!hasColumn(db, table, name)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${definition}`);
  }
}

function applySchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS snapshots (
      id                 INTEGER PRIMARY KEY AUTOINCREMENT,
      ts                 INTEGER NOT NULL,
      tick               INTEGER NOT NULL,
      cpu_used           REAL    NOT NULL DEFAULT 0,
      cpu_limit          REAL    NOT NULL DEFAULT 0,
      cpu_bucket         INTEGER NOT NULL DEFAULT 0,
      total_creeps       INTEGER NOT NULL DEFAULT 0,
      total_rooms        INTEGER NOT NULL DEFAULT 0,
      gcl_level          INTEGER NOT NULL DEFAULT 0,
      gcl_progress       REAL    NOT NULL DEFAULT 0,
      gcl_progress_total REAL    NOT NULL DEFAULT 0,
      credits            REAL    NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS room_snapshots (
      id                         INTEGER PRIMARY KEY AUTOINCREMENT,
      snapshot_id                INTEGER NOT NULL REFERENCES snapshots(id) ON DELETE CASCADE,
      room                       TEXT    NOT NULL,
      shard                      TEXT    NOT NULL DEFAULT 'unknown',
      rcl                        INTEGER NOT NULL DEFAULT 0,
      energy                     INTEGER NOT NULL DEFAULT 0,
      energy_cap                 INTEGER NOT NULL DEFAULT 0,
      creeps                     INTEGER NOT NULL DEFAULT 0,
      spawns                     INTEGER NOT NULL DEFAULT 0,
      controller_progress        REAL    NOT NULL DEFAULT 0,
      controller_progress_total  REAL    NOT NULL DEFAULT 0,
      ticks_to_downgrade         INTEGER NOT NULL DEFAULT 0,
      storage_energy             REAL    NOT NULL DEFAULT 0,
      terminal_energy            REAL    NOT NULL DEFAULT 0,
      hostiles                   INTEGER NOT NULL DEFAULT 0,
      roles_json                 TEXT    NOT NULL DEFAULT '{}'
    );

    CREATE INDEX IF NOT EXISTS idx_snapshots_ts ON snapshots(ts);
    CREATE INDEX IF NOT EXISTS idx_room_snap_room ON room_snapshots(room, snapshot_id);
    CREATE INDEX IF NOT EXISTS idx_room_snap_shard ON room_snapshots(shard, snapshot_id);
  `);

  // Migrations for existing DB files.
  ensureColumn(db, 'snapshots', 'total_creeps INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'snapshots', 'total_rooms INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'snapshots', 'gcl_level INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'snapshots', 'gcl_progress REAL NOT NULL DEFAULT 0');
  ensureColumn(db, 'snapshots', 'gcl_progress_total REAL NOT NULL DEFAULT 0');
  ensureColumn(db, 'snapshots', 'credits REAL NOT NULL DEFAULT 0');

  ensureColumn(db, 'room_snapshots', "shard TEXT NOT NULL DEFAULT 'unknown'");
  ensureColumn(db, 'room_snapshots', 'controller_progress REAL NOT NULL DEFAULT 0');
  ensureColumn(db, 'room_snapshots', 'controller_progress_total REAL NOT NULL DEFAULT 0');
  ensureColumn(db, 'room_snapshots', 'ticks_to_downgrade INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'room_snapshots', 'storage_energy REAL NOT NULL DEFAULT 0');
  ensureColumn(db, 'room_snapshots', 'terminal_energy REAL NOT NULL DEFAULT 0');
  ensureColumn(db, 'room_snapshots', 'hostiles INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'room_snapshots', "roles_json TEXT NOT NULL DEFAULT '{}'");

  // v2: everything else the bot already reports.
  ensureColumn(db, 'snapshots', 'cpu_per_creep REAL NOT NULL DEFAULT 0');
  ensureColumn(db, 'snapshots', 'memory_bytes INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'snapshots', 'owned_rooms INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'snapshots', 'pixels INTEGER');
  ensureColumn(db, 'snapshots', "roles_cpu_json TEXT NOT NULL DEFAULT '{}'");
  ensureColumn(db, 'snapshots', "phases_json TEXT NOT NULL DEFAULT '{}'");

  ensureColumn(db, 'room_snapshots', 'owned INTEGER NOT NULL DEFAULT 1');
  ensureColumn(db, 'room_snapshots', 'room_cpu REAL NOT NULL DEFAULT 0');
  ensureColumn(db, 'room_snapshots', 'hostile_offence INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'room_snapshots', 'safe_mode INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'room_snapshots', "distress_json TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, 'room_snapshots', 'tower_count INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'room_snapshots', 'tower_energy INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'room_snapshots', 'policy TEXT');
  ensureColumn(db, 'room_snapshots', 'gcl_focus INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'room_snapshots', 'upgrade_per_tick REAL NOT NULL DEFAULT 0');

  // v3: colony metrics over time (boosts, chemistry, deficit, energy, remote).
  ensureColumn(db, 'snapshots', "metrics_json TEXT NOT NULL DEFAULT '{}'");
  // Which deploy each frame came from (bot CPU-32), and its creep CPU by
  // branch (bot lib.profile): logic a run and CPU a tick, for trends and
  // for judging a deploy.
  ensureColumn(db, 'snapshots', 'build_sha TEXT');
  ensureColumn(db, 'snapshots', 'build_subject TEXT');
  ensureColumn(db, 'snapshots', 'build_at INTEGER');
  ensureColumn(db, 'snapshots', "profile_json TEXT NOT NULL DEFAULT '{}'");

  // v5: what the dashboard changed in the game, and when (api/action), so a
  // change can be set beside what followed it.
  db.exec(`
    CREATE TABLE IF NOT EXISTS actions (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      ts         INTEGER NOT NULL,
      action     TEXT    NOT NULL,
      args_json  TEXT    NOT NULL DEFAULT '{}',
      expression TEXT    NOT NULL,
      ok         INTEGER NOT NULL DEFAULT 1,
      error      TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_actions_ts ON actions(ts);
  `);

  // v4: each room's rebuild onto its modular plan (bot lib.rebuild, LAY-05):
  // its stage and phase, what is left to move and its energy, so the
  // migration can be followed and a stalled one seen.
  ensureColumn(db, 'room_snapshots', 'layout_stage TEXT');
  ensureColumn(db, 'room_snapshots', 'layout_phase TEXT');
  ensureColumn(db, 'room_snapshots', 'layout_paused INTEGER');
  ensureColumn(db, 'room_snapshots', 'layout_moving INTEGER');
  ensureColumn(db, 'room_snapshots', 'layout_move_energy REAL');
  ensureColumn(db, 'room_snapshots', 'layout_score INTEGER');

  // v6: how busy the room's spawns were and what its upgraders did (bot
  // lib.activity, ECO-45). Null and '{}' before the bot reported them.
  ensureColumn(db, 'room_snapshots', 'spawn_busy REAL');
  ensureColumn(db, 'room_snapshots', "upgraders_json TEXT NOT NULL DEFAULT '{}'");
}

async function downloadBlob() {
  try {
    const { head } = await import('@vercel/blob');
    const info = await head(BLOB_KEY);
    if (!info) return false;
    const res = await fetch(info.downloadUrl);
    if (!res.ok) return false;
    writeFileSync(BLOB_TMP_PATH, Buffer.from(await res.arrayBuffer()));
    return true;
  } catch {
    return false;
  }
}

async function uploadBlob() {
  const { put } = await import('@vercel/blob');
  const buf = readFileSync(BLOB_TMP_PATH);
  await put(BLOB_KEY, buf, {
    access: 'public',
    contentType: 'application/x-sqlite3',
    addRandomSuffix: false,
  });
}

async function openDb() {
  if (isVercel()) {
    await downloadBlob();
    const db = new Database(BLOB_TMP_PATH);
    applySchema(db);
    return db;
  }

  if (!existsSync(LOCAL_DB_DIR)) {
    mkdirSync(LOCAL_DB_DIR, { recursive: true });
  }
  const db = new Database(LOCAL_DB_PATH);
  applySchema(db);
  return db;
}

function safeJson(value, fallback = {}) {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

/**
 * Colony-wide numbers worth charting over time, from a normalized frame. Flat,
 * numeric only (averaged per key when points are folded); a key the frame
 * cannot supply is left out, not zeroed.
 */
/**
 * Creep CPU by branch, flat for averaging: `role:label|logic` is logic a run,
 * `role:label|tick` CPU a tick (bot lib.profile top), and `role|logic` a
 * role's own logic a tick (CPU-27 accounting).
 */
export function profileOf(s) {
  const p = s.global?.profile;
  const out = {};
  if (!p) return out;
  for (const t of p.top || []) {
    if (Number.isFinite(t.logicPerRun)) out[`${t.key}|logic`] = t.logicPerRun;
    if (Number.isFinite(t.perTick)) out[`${t.key}|tick`] = t.perTick;
  }
  for (const a of p.accounting || []) if (Number.isFinite(a.logic)) out[`${a.role}|logic`] = a.logic;
  return out;
}

/**
 * The deploys in a run of snapshot rows, oldest first: each commit once, at
 * its deploy time when known (else the first frame from it).
 */
export function deploysIn(rows, from = 0, to = Infinity) {
  const seen = new Map();
  for (const r of rows) {
    if (!r.build_sha || seen.has(r.build_sha)) continue;
    seen.set(r.build_sha, { sha: r.build_sha, subject: r.build_subject || null, ts: Number(r.build_at) || r.ts });
  }
  return [...seen.values()].filter((d) => d.ts >= from && d.ts <= to).sort((a, b) => a.ts - b.ts);
}

export function metricsOf(s) {
  const m = {};
  const put = (k, v) => { if (v !== null && v !== undefined && Number.isFinite(Number(v))) m[k] = Number(v); };
  const owned = (s.rooms || []).filter((r) => r.owned);
  put('cpuAvg', s.cpu?.avg);
  if (owned.some((r) => r.upgradeWork !== undefined)) {
    put('upgradeWork', owned.reduce((n, r) => n + (Number(r.upgradeWork) || 0), 0));
    put('boostedWork', owned.reduce((n, r) => n + (Number(r.boostedWork) || 0), 0));
  }
  if (owned.some((r) => r.policy)) {
    put('deficitRooms', owned.filter((r) => r.policy === 'deficit' || r.policy === 'bootstrap').length);
  }
  const chem = s.global?.chem;
  if (chem) {
    const st = chem.stock || {};
    for (const [k, key] of [['GH', 'gh'], ['GH2O', 'gh2o'], ['OH', 'oh'], ['L', 'l'], ['UL', 'ul'], ['ZK', 'zk'], ['G', 'g']]) put(key, st[k]);
    put('chemIdle', chem.step ? 0 : 1);
    put('roomsShort', chem.roomsShort);
    if (chem.labTime) put('hubReacting', chem.labTime.hub?.reacting ?? 0);
  }
  const e = s.global?.energy?.total;
  if (e) {
    for (const k of ['in', 'upgrade', 'spawn', 'banked', 'bought', 'remote', 'harvest', 'linkLoss', 'freight', 'other']) put(`energy_${k}`, e[k]);
    put('energy_repair', (Number(e.repair) || 0) + (Number(e.towerRepair) || 0));
  }
  // Waste (bot lib.waste, ECO-37): energy left in the sources (capacity less
  // the ledger's harvest, per room), decaying on the ground, and in creeps
  // that died early; CPU a full bucket lost and idle creeps cost.
  const perRoom = s.global?.energy?.rooms || {};
  const withCap = owned.filter((r) => r.harvestCap !== null && r.harvestCap !== undefined);
  if (withCap.length) {
    put('waste_unharvested', withCap.reduce((n, r) => n + Math.max(0, r.harvestCap - (Number(perRoom[r.name]?.harvest) || 0)), 0));
    put('harvestCap', withCap.reduce((n, r) => n + r.harvestCap, 0));
    put('waste_decay', owned.reduce((n, r) => n + (Number(r.decay) || 0), 0));
  }
  const w = s.global?.waste;
  if (w) {
    put('waste_cpuOverflow', w.cpuOverflow);
    put('waste_early', w.early?.energy);
    put('waste_idleCpu', Object.values(w.idle || {}).reduce((n, v) => n + (Number(v.idleCpu) || 0), 0));
  }
  // Credits a tick by what bought or sold them (bot lib.credits, ECO-45).
  const cf = s.global?.creditFlow;
  if (cf) for (const k of ['energyBuy', 'boostBuy', 'powerBuy', 'otherBuy', 'sales', 'other', 'net']) put(`credit_${k}`, cf[k]);
  const busy = owned.filter((r) => r.spawnBusy !== null && r.spawnBusy !== undefined);
  if (busy.length) put('spawnBusy', busy.reduce((n, r) => n + r.spawnBusy, 0) / busy.length);
  const ups = owned.filter((r) => r.upgraders);
  if (ups.length) {
    let up = 0, all = 0;
    for (const r of ups) for (const [k, v] of Object.entries(r.upgraders)) { all += v; if (k === 'upgrade') up += v; }
    if (all > 0) put('upgraderBusy', up / all);
  }
  const remote = s.global?.remote;
  if (remote) {
    let energy = 0, cpu = 0, active = 0;
    for (const o of Object.values(remote)) {
      if (!o.active) continue;
      active++;
      const w = Math.max(1, o.window || 0);
      energy += (o.energy || 0) / w;
      cpu += (o.cpu || 0) / w;
    }
    put('remoteOps', active);
    put('remoteEnergy', energy);
    put('remoteCpu', cpu);
  }
  return m;
}

export async function persistSnapshot(stats) {
  const db = await openDb();

  // The stats segment only changes every 20 game ticks; a second poll of the
  // same frame would be a duplicate point.
  const last = db.prepare('SELECT tick FROM snapshots ORDER BY ts DESC LIMIT 1').get();
  if (last && last.tick === stats.tick) {
    db.close();
    return;
  }

  const insertSnap = db.prepare(`
    INSERT INTO snapshots (
      ts, tick, cpu_used, cpu_limit, cpu_bucket,
      total_creeps, total_rooms, owned_rooms,
      gcl_level, gcl_progress, gcl_progress_total,
      credits, pixels,
      cpu_per_creep, memory_bytes,
      roles_cpu_json, phases_json, metrics_json,
      build_sha, build_subject, build_at, profile_json
    ) VALUES (
      @ts, @tick, @cpu_used, @cpu_limit, @cpu_bucket,
      @total_creeps, @total_rooms, @owned_rooms,
      @gcl_level, @gcl_progress, @gcl_progress_total,
      @credits, @pixels,
      @cpu_per_creep, @memory_bytes,
      @roles_cpu_json, @phases_json, @metrics_json,
      @build_sha, @build_subject, @build_at, @profile_json
    )
  `);

  const insertRoom = db.prepare(`
    INSERT INTO room_snapshots (
      snapshot_id, room, shard, rcl, owned,
      energy, energy_cap, creeps, spawns,
      controller_progress, controller_progress_total,
      ticks_to_downgrade,
      storage_energy, terminal_energy,
      hostiles, hostile_offence, safe_mode,
      room_cpu, roles_json, distress_json,
      tower_count, tower_energy,
      policy, gcl_focus, upgrade_per_tick,
      layout_stage, layout_phase, layout_paused, layout_moving, layout_move_energy, layout_score,
      spawn_busy, upgraders_json
    ) VALUES (
      @snapshot_id, @room, @shard, @rcl, @owned,
      @energy, @energy_cap, @creeps, @spawns,
      @controller_progress, @controller_progress_total,
      @ticks_to_downgrade,
      @storage_energy, @terminal_energy,
      @hostiles, @hostile_offence, @safe_mode,
      @room_cpu, @roles_json, @distress_json,
      @tower_count, @tower_energy,
      @policy, @gcl_focus, @upgrade_per_tick,
      @layout_stage, @layout_phase, @layout_paused, @layout_moving, @layout_move_energy, @layout_score,
      @spawn_busy, @upgraders_json
    )
  `);

  const tx = db.transaction((s) => {
    const { lastInsertRowid } = insertSnap.run({
      ts: s.ts,
      tick: s.tick,
      cpu_used: s.cpu.used,
      cpu_limit: s.cpu.limit,
      cpu_bucket: s.cpu.bucket,
      total_creeps: s.totals?.creeps ?? 0,
      total_rooms: s.totals?.rooms ?? 0,
      owned_rooms: s.totals?.ownedRooms ?? 0,
      gcl_level: s.global?.gcl?.level ?? 0,
      gcl_progress: s.global?.gcl?.progress ?? 0,
      gcl_progress_total: s.global?.gcl?.progressTotal ?? 0,
      credits: s.global?.credits ?? 0,
      pixels: s.global?.pixels ?? null,
      cpu_per_creep: s.cpuPerCreep ?? 0,
      memory_bytes: s.memoryBytes ?? 0,
      roles_cpu_json: JSON.stringify(s.roles || {}),
      phases_json: JSON.stringify(Object.fromEntries((s.phases || []).map((p) => [p.name, p.duration]))),
      metrics_json: JSON.stringify(metricsOf(s)),
      build_sha: s.global?.build?.sha ?? null,
      build_subject: s.global?.build?.subject ?? null,
      build_at: s.global?.build?.at ?? null,
      profile_json: JSON.stringify(profileOf(s)),
    });

    for (const room of s.rooms || []) {
      insertRoom.run({
        snapshot_id: lastInsertRowid,
        room: room.name,
        shard: room.shard || 'unknown',
        rcl: room.rcl,
        energy: room.energy,
        energy_cap: room.energyCapacity,
        creeps: room.creeps,
        spawns: room.spawns,
        controller_progress: room.controllerProgress ?? 0,
        controller_progress_total: room.controllerProgressTotal ?? 0,
        ticks_to_downgrade: room.ticksToDowngrade ?? 0,
        storage_energy: room.storageEnergy ?? 0,
        terminal_energy: room.terminalEnergy ?? 0,
        hostiles: room.hostiles ?? 0,
        hostile_offence: room.hostileOffence ?? 0,
        safe_mode: room.safeMode ?? 0,
        owned: room.owned === false ? 0 : 1,
        room_cpu: room.cpuTotal ?? 0,
        roles_json: JSON.stringify(room.creepsByRole || {}),
        distress_json: JSON.stringify(room.distress || []),
        tower_count: room.towerCount ?? 0,
        tower_energy: room.towerEnergy ?? 0,
        policy: room.policy ?? null,
        gcl_focus: room.gclFocus ? 1 : 0,
        upgrade_per_tick: room.upgradePerTick ?? 0,
        layout_stage: room.layout?.stage ?? null,
        layout_phase: room.layout?.phase ?? null,
        layout_paused: room.layout ? (room.layout.paused ? 1 : 0) : null,
        layout_moving: room.layout?.moving ?? null,
        layout_move_energy: room.layout?.moveEnergy ?? null,
        layout_score: room.layout?.score ?? null,
        spawn_busy: room.spawnBusy ?? null,
        // An owned room from a bot that reports upgraders, with none this
        // frame, is a frame of no upgrading: kept as {"none":0}, not '{}'
        // (no data), so averages count it.
        upgraders_json: JSON.stringify(room.upgraders || (room.owned && room.spawnBusy !== null && room.spawnBusy !== undefined ? { none: 0 } : {})),
      });
    }
  });

  tx(stats);
  noteConsoleChange(db, stats);
  db.close();

  if (isVercel()) {
    await uploadBlob();
  }
}

// A strategy change made at the game console (the frame's strategy.at and
// .last), logged once beside the dashboard's own actions, so every change
// can be judged by what followed it. Its time comes from its tick at the
// recent tick rate. One the dashboard sent (within 10 minutes) is not logged
// twice.
function noteConsoleChange(db, s) {
  const st = s.global?.strategy;
  if (!st?.at || !st.last || !s.tick || !s.ts) return;
  const seen = db.prepare("SELECT 1 FROM actions WHERE action = 'console' AND args_json = ?").get(JSON.stringify({ at: st.at }));
  if (seen) return;
  const prev = db.prepare('SELECT ts, tick FROM snapshots WHERE tick < ? ORDER BY ts DESC LIMIT 1 OFFSET 30').get(s.tick);
  const msPerTick = prev && s.tick > prev.tick ? (s.ts - prev.ts) / (s.tick - prev.tick) : 4000;
  const ts = Math.round(s.ts - (s.tick - st.at) * msPerTick);
  const sent = db.prepare('SELECT 1 FROM actions WHERE ok = 1 AND action != ? AND ts BETWEEN ? AND ?').get('console', ts - 600_000, ts + 600_000);
  db.prepare('INSERT INTO actions (ts, action, args_json, expression, ok, error) VALUES (?, ?, ?, ?, ?, ?)')
    .run(ts, 'console', JSON.stringify({ at: st.at, dashboard: !!sent }), st.last, 1, null);
}

export async function queryHistory({ room, limit = 288, since } = {}) {
  const db = await openDb();

  let rows;
  if (room) {
    const sinceClause = since ? 'AND s.ts >= @since' : '';
    rows = db.prepare(`
      SELECT
        s.ts, s.tick,
        s.cpu_used, s.cpu_limit, s.cpu_bucket,
        s.total_creeps, s.total_rooms,
        s.gcl_level, s.gcl_progress, s.gcl_progress_total,
        s.credits,
        r.room, r.shard, r.rcl,
        r.energy, r.energy_cap,
        r.creeps, r.spawns,
        r.controller_progress, r.controller_progress_total,
        r.ticks_to_downgrade,
        r.storage_energy, r.terminal_energy,
        r.hostiles, r.roles_json
      FROM snapshots s
      JOIN room_snapshots r ON r.snapshot_id = s.id
      WHERE r.room = @room ${sinceClause}
      ORDER BY s.ts DESC
      LIMIT @limit
    `).all({ room, limit, since: since ?? 0 });
  } else {
    const sinceClause = since ? 'AND ts >= @since' : '';
    rows = db.prepare(`
      SELECT
        ts, tick,
        cpu_used, cpu_limit, cpu_bucket,
        total_creeps, total_rooms,
        gcl_level, gcl_progress, gcl_progress_total,
        credits
      FROM snapshots
      WHERE 1=1 ${sinceClause}
      ORDER BY ts DESC
      LIMIT @limit
    `).all({ limit, since: since ?? 0 });
  }

  db.close();

  if (room) {
    return rows.map((r) => ({ ...r, roles: safeJson(r.roles_json, {}) }));
  }
  return rows;
}

// ─── Range queries, downsampled ──────────────────────────────────────────────
//
// The dashboard asks for a time range and a target point count. Rows in each
// time bucket are folded into one point: gauges averaged, counters and levels
// taken from the bucket's last row, and JSON maps averaged per key. One request
// returns every room, instead of one request per room.

const GLOBAL_AVG = ['cpu_used', 'cpu_limit', 'cpu_bucket', 'total_creeps', 'total_rooms', 'owned_rooms', 'cpu_per_creep', 'memory_bytes'];
// bucket_last: the bucket at the end of each point (cpu_bucket is averaged),
// for CPU from bucket change.
const GLOBAL_LAST = ['tick', 'gcl_level', 'gcl_progress', 'gcl_progress_total', 'credits', 'pixels', 'bucket_last'];
const ROOM_AVG = ['energy', 'energy_cap', 'creeps', 'storage_energy', 'terminal_energy', 'hostiles', 'hostile_offence', 'room_cpu', 'tower_energy', 'upgrade_per_tick', 'spawn_busy'];
const ROOM_LAST = ['tick', 'rcl', 'owned', 'spawns', 'controller_progress', 'controller_progress_total', 'ticks_to_downgrade', 'safe_mode', 'tower_count', 'policy', 'gcl_focus',
  'layout_stage', 'layout_phase', 'layout_paused', 'layout_moving', 'layout_move_energy', 'layout_score'];

function bucketSizeFor(since, until, points) {
  const span = Math.max(1, until - since);
  return Math.max(60_000, Math.ceil(span / Math.max(1, points)));
}

function averageMaps(maps) {
  const sums = {};
  let n = 0;
  for (const m of maps) {
    // Rows from before a column existed hold '{}': no data, not zero.
    if (!m || typeof m !== 'object' || !Object.keys(m).length) continue;
    n++;
    for (const [k, v] of Object.entries(m)) {
      if (v && typeof v === 'object') {
        // role CPU entries: { count, cpu, cpuPer }
        const acc = sums[k] || (sums[k] = { count: 0, cpu: 0 });
        acc.count += Number(v.count) || 0;
        acc.cpu += Number(v.cpu) || 0;
      } else {
        sums[k] = (sums[k] || 0) + (Number(v) || 0);
      }
    }
  }
  if (!n) return {};
  const out = {};
  for (const [k, v] of Object.entries(sums)) {
    if (typeof v === 'object') {
      const count = v.count / n;
      const cpu = v.cpu / n;
      out[k] = { count, cpu, cpuPer: count ? cpu / count : 0 };
    } else {
      out[k] = v / n;
    }
  }
  return out;
}

// Metrics: each key averaged over the rows that have it (a key missing from a
// row is unknown there, not zero).
function averageByKey(maps) {
  const sums = {};
  const counts = {};
  for (const m of maps) {
    if (!m || typeof m !== 'object') continue;
    for (const [k, v] of Object.entries(m)) {
      const n = Number(v);
      if (!Number.isFinite(n)) continue;
      sums[k] = (sums[k] || 0) + n;
      counts[k] = (counts[k] || 0) + 1;
    }
  }
  const out = {};
  for (const k of Object.keys(sums)) out[k] = sums[k] / counts[k];
  return out;
}

function fold(rows, bucketMs, avgCols, lastCols, mapCols) {
  const buckets = new Map();
  for (const r of rows) {
    const key = Math.floor(r.ts / bucketMs) * bucketMs;
    let b = buckets.get(key);
    if (!b) { b = []; buckets.set(key, b); }
    b.push(r);
  }

  const out = [];
  for (const [start, group] of [...buckets.entries()].sort((a, b) => a[0] - b[0])) {
    const lastRow = group[group.length - 1];
    const point = { ts: lastRow.ts, bucket: start, samples: group.length };
    // Averaged over the rows that have the column: a null (before the bot
    // reported it) is unknown, not zero.
    for (const c of avgCols) {
      const vals = group.map((r) => r[c]).filter((v) => v !== null && v !== undefined);
      point[c] = vals.length ? vals.reduce((s, v) => s + (Number(v) || 0), 0) / vals.length : null;
    }
    for (const c of lastCols) point[c] = lastRow[c];
    for (const [col, name] of mapCols) {
      if (name === 'metrics' || name === 'profile') {
        point[name] = averageByKey(group.map((r) => safeJson(r[col], {})));
        continue;
      }
      // Upgraders by act: a missing act in a frame that has data is 0.
      if (name === 'upgraders') {
        const maps = group.map((r) => safeJson(r[col], {})).filter((m) => Object.keys(m).length);
        const sum = {};
        for (const m of maps) for (const [k, v] of Object.entries(m)) if (k !== 'none') sum[k] = (sum[k] || 0) + (Number(v) || 0);
        point[name] = maps.length ? Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, v / maps.length])) : null;
        continue;
      }
      point[name] = name === 'roles' || name === 'distress'
        ? safeJson(lastRow[col], name === 'distress' ? [] : {})
        : averageMaps(group.map((r) => safeJson(r[col], {})));
    }
    out.push(point);
  }
  return out;
}

/**
 * Global series for a time range.
 * @returns {{rows: object[], bucketMs: number}}
 */
export async function queryRange({ since = 0, until = Date.now(), points = 240 } = {}) {
  const db = await openDb();
  const rows = db.prepare(`
    SELECT ts, ${[...GLOBAL_AVG, ...GLOBAL_LAST.filter((c) => c !== 'bucket_last')].join(', ')},
           cpu_bucket AS bucket_last, roles_cpu_json, phases_json, metrics_json,
           build_sha, build_subject, build_at, profile_json
    FROM snapshots
    WHERE ts >= @since AND ts <= @until
    ORDER BY ts ASC
  `).all({ since, until });
  db.close();

  const from = rows.length ? rows[0].ts : since;
  const bucketMs = bucketSizeFor(from, until, points);
  return {
    bucketMs,
    rows: fold(rows, bucketMs, GLOBAL_AVG, GLOBAL_LAST,
      [['roles_cpu_json', 'roles_cpu'], ['phases_json', 'phases'], ['metrics_json', 'metrics'], ['profile_json', 'profile']]),
    // Each deploy in the range (bot CPU-32), at its deploy time.
    deploys: deploysIn(rows, since, until),
  };
}

/**
 * Per-room series for a time range, every room in one response.
 * @returns {{rooms: Object<string, object[]>, bucketMs: number}}
 */
export async function queryRoomsRange({ since = 0, until = Date.now(), points = 120 } = {}) {
  const db = await openDb();
  const rows = db.prepare(`
    SELECT s.ts, s.tick, r.room, r.shard, ${[...ROOM_AVG, ...ROOM_LAST.filter((c) => c !== 'tick')].map((c) => `r.${c}`).join(', ')},
           r.roles_json, r.distress_json, r.upgraders_json
    FROM snapshots s
    JOIN room_snapshots r ON r.snapshot_id = s.id
    WHERE s.ts >= @since AND s.ts <= @until
    ORDER BY s.ts ASC
  `).all({ since, until });
  db.close();

  const from = rows.length ? rows[0].ts : since;
  const bucketMs = bucketSizeFor(from, until, points);
  const byRoom = {};
  for (const r of rows) (byRoom[r.room] || (byRoom[r.room] = [])).push(r);

  const rooms = {};
  for (const [name, list] of Object.entries(byRoom)) {
    rooms[name] = fold(list, bucketMs, ROOM_AVG, ROOM_LAST, [['roles_json', 'roles'], ['distress_json', 'distress'], ['upgraders_json', 'upgraders']]);
  }
  return { bucketMs, rooms };
}

// ─── This week against the last ──────────────────────────────────────────────
//
// Headline figures for two back-to-back windows of `span`. Rates come from
// consecutive snapshots no further apart than PAIR_GAP_MS, so hours the
// recorder was off count as missing, not as a slow stretch. `coverage` is the
// share of each window recorded.

const PAIR_GAP_MS = 10 * 60_000;
const WEEK_METRICS = ['energy_harvest', 'energy_upgrade', 'energy_bought', 'remoteEnergy', 'credit_net', 'spawnBusy', 'upgraderBusy'];

function windowStats(rows, roomAgg, from, to) {
  const inWin = rows.filter((r) => r.ts >= from && r.ts < to);
  const out = { points: inWin.length, coverage: 0 };
  if (!inWin.length) return out;
  let ms = 0, ticks = 0, gcl = 0, credits = 0;
  for (let i = 1; i < inWin.length; i++) {
    const a = inWin[i - 1], b = inWin[i];
    const gap = b.ts - a.ts;
    if (gap <= 0 || gap > PAIR_GAP_MS || b.tick <= a.tick) continue;
    ms += gap;
    ticks += b.tick - a.tick;
    credits += b.credits - a.credits;
    gcl += b.gcl_level > a.gcl_level ? (a.gcl_progress_total - a.gcl_progress) + b.gcl_progress : b.gcl_progress - a.gcl_progress;
  }
  const avg = (k) => inWin.reduce((s, r) => s + (Number(r[k]) || 0), 0) / inWin.length;
  out.coverage = Math.min(1, ms / (to - from));
  out.cpu = avg('cpu_used');
  out.bucket = avg('cpu_bucket');
  out.creeps = avg('total_creeps');
  out.ownedRooms = inWin.at(-1).owned_rooms;
  out.gclPerTick = ticks ? gcl / ticks : null;
  out.creditsPerDay = ms ? (credits / ms) * 86_400_000 : null;
  out.msPerTick = ticks ? ms / ticks : null;
  const metrics = averageByKey(inWin.map((r) => safeJson(r.metrics_json, {})));
  for (const k of WEEK_METRICS) if (metrics[k] !== undefined) out[k] = metrics[k];
  // Creep logic a run by branch (bot lib.profile): what a deploy moved.
  const logic = averageByKey(inWin.map((r) => safeJson(r.profile_json, {})));
  out.logic = Object.fromEntries(Object.entries(logic).filter(([k]) => k.endsWith('|logic')).map(([k, v]) => [k.slice(0, -6), v]));
  const rooms = roomAgg.filter((r) => r.ts >= from && r.ts < to);
  if (rooms.length) {
    out.upgradePerTick = rooms.reduce((s, r) => s + (Number(r.up) || 0), 0) / rooms.length;
    out.bank = rooms.reduce((s, r) => s + (Number(r.bank) || 0), 0) / rooms.length;
  }
  return out;
}

/**
 * Every change in the last `days` (settings and presets from the dashboard
 * or the console, rebuild commands), each with the `hours` before it against
 * the `hours` after (or as many as have passed).
 * @returns {{ hours: number, changes: object[] }}
 */
export async function queryImpacts({ days = 7, hours = 6, now = Date.now() } = {}) {
  const span = hours * 3_600_000;
  const since = now - days * 86_400_000;
  const db = await openDb();
  const changes = db.prepare(`
    SELECT ts, action, args_json, expression FROM actions
    WHERE ok = 1 AND ts >= ? AND action NOT IN ('preview') ORDER BY ts ASC
  `).all(since).map((a) => ({ ...a, args: safeJson(a.args_json, {}) }))
    // A console entry for a change the dashboard sent is the same change.
    .filter((a) => !(a.action === 'console' && a.args.dashboard));
  const from = since - span;
  const rows = db.prepare(`
    SELECT ts, tick, cpu_used, cpu_bucket, total_creeps, owned_rooms, gcl_level, gcl_progress, gcl_progress_total, credits, metrics_json,
           build_sha, build_subject, build_at, profile_json
    FROM snapshots WHERE ts >= ? AND ts <= ? ORDER BY ts ASC
  `).all(from, now);
  const roomAgg = db.prepare(`
    SELECT s.ts, SUM(r.upgrade_per_tick) AS up, SUM(r.storage_energy + r.terminal_energy) AS bank
    FROM snapshots s JOIN room_snapshots r ON r.snapshot_id = s.id
    WHERE s.ts >= ? AND s.ts <= ? AND r.owned = 1
    GROUP BY s.id ORDER BY s.ts ASC
  `).all(from, now);
  db.close();
  // Deploys count as changes too (bot CPU-32): what the code did, judged like
  // a setting. The first commit seen has no deploy before it to compare with
  // unless its deploy time is inside the window.
  const deploys = deploysIn(rows, since, now).map((d) => ({
    ts: d.ts, action: 'deploy', args: { sha: d.sha }, expression: `deploy ${d.sha}${d.subject ? `: ${d.subject}` : ''}`,
  }));
  const all = [...changes, ...deploys].sort((a, b) => a.ts - b.ts);
  return {
    hours,
    changes: all.map((c) => {
      const end = Math.min(now, c.ts + span);
      return {
        ts: c.ts, source: c.action === 'deploy' ? 'deploy' : c.action === 'console' ? 'console' : 'dashboard', action: c.action, expression: c.expression,
        afterHours: Math.max(0, (end - c.ts) / 3_600_000),
        before: windowStats(rows, roomAgg, c.ts - span, c.ts),
        after: windowStats(rows, roomAgg, c.ts, end + 1),
      };
    }),
  };
}

/**
 * This window of `span` against the one before it.
 * @returns {{ span: number, until: number, cur: object, prev: object }}
 */
export async function queryCompare({ until = Date.now(), span = 7 * 86_400_000 } = {}) {
  const db = await openDb();
  const since = until - 2 * span;
  const rows = db.prepare(`
    SELECT ts, tick, cpu_used, cpu_bucket, total_creeps, owned_rooms, gcl_level, gcl_progress, gcl_progress_total, credits, metrics_json
    FROM snapshots WHERE ts >= @since AND ts <= @until ORDER BY ts ASC
  `).all({ since, until });
  const roomAgg = db.prepare(`
    SELECT s.ts, SUM(r.upgrade_per_tick) AS up, SUM(r.storage_energy + r.terminal_energy) AS bank
    FROM snapshots s JOIN room_snapshots r ON r.snapshot_id = s.id
    WHERE s.ts >= @since AND s.ts <= @until AND r.owned = 1
    GROUP BY s.id ORDER BY s.ts ASC
  `).all({ since, until });
  db.close();
  return {
    span, until,
    cur: windowStats(rows, roomAgg, until - span, until + 1),
    prev: windowStats(rows, roomAgg, since, until - span),
  };
}

/** Record one game action the dashboard sent (or tried to). */
export async function logAction({ action, args = {}, expression, ok = true, error = null }) {
  const db = await openDb();
  db.prepare('INSERT INTO actions (ts, action, args_json, expression, ok, error) VALUES (?, ?, ?, ?, ?, ?)')
    .run(Date.now(), action, JSON.stringify(args), expression, ok ? 1 : 0, error);
  db.close();
  if (isVercel()) await uploadBlob();
}

/** The newest game actions first. */
export async function queryActions({ limit = 50, since = 0 } = {}) {
  const db = await openDb();
  const rows = db.prepare('SELECT ts, action, args_json, expression, ok, error FROM actions WHERE ts >= ? ORDER BY ts DESC LIMIT ?')
    .all(since, Math.min(500, limit));
  db.close();
  return rows.map((r) => ({ ts: r.ts, action: r.action, args: safeJson(r.args_json, {}), expression: r.expression, ok: !!r.ok, error: r.error }));
}

export async function queryLatestSnapshot() {
  const db = await openDb();

  const snap = db.prepare(`
    SELECT
      id, ts, tick,
      cpu_used, cpu_limit, cpu_bucket,
      total_creeps, total_rooms, owned_rooms,
      gcl_level, gcl_progress, gcl_progress_total,
      credits, pixels, cpu_per_creep, memory_bytes,
      roles_cpu_json, phases_json
    FROM snapshots
    ORDER BY ts DESC
    LIMIT 1
  `).get();

  if (!snap) {
    db.close();
    return null;
  }

  const rooms = db.prepare(`
    SELECT
      room, shard, rcl,
      energy, energy_cap,
      creeps, spawns,
      controller_progress, controller_progress_total,
      ticks_to_downgrade,
      storage_energy, terminal_energy,
      hostiles, hostile_offence, safe_mode, owned, room_cpu,
      roles_json, distress_json, tower_count, tower_energy,
      policy, gcl_focus, upgrade_per_tick
    FROM room_snapshots
    WHERE snapshot_id = @snapshotId
    ORDER BY room ASC
  `).all({ snapshotId: snap.id });

  db.close();

  return {
    tick: snap.tick,
    cpu: {
      used: snap.cpu_used,
      limit: snap.cpu_limit,
      bucket: snap.cpu_bucket,
      start: snap.cpu_used,
    },
    phases: Object.entries(safeJson(snap.phases_json, {})).map(([name, duration]) => ({ name, duration })),
    roles: safeJson(snap.roles_cpu_json, {}),
    cpuPerCreep: snap.cpu_per_creep,
    memoryBytes: snap.memory_bytes,
    rooms: rooms.map((r) => ({
      owned: r.owned !== 0,
      hostileOffence: r.hostile_offence,
      safeMode: r.safe_mode,
      cpu: {},
      cpuTotal: r.room_cpu,
      distress: safeJson(r.distress_json, []),
      towerCount: r.tower_count,
      towerEnergy: r.tower_energy,
      policy: r.policy,
      gclFocus: r.gcl_focus === 1,
      upgradePerTick: r.upgrade_per_tick,
      name: r.room,
      shard: r.shard,
      rcl: r.rcl,
      energy: r.energy,
      energyCapacity: r.energy_cap,
      creeps: r.creeps,
      spawns: r.spawns,
      controllerProgress: r.controller_progress,
      controllerProgressTotal: r.controller_progress_total,
      ticksToDowngrade: r.ticks_to_downgrade,
      storageEnergy: r.storage_energy,
      terminalEnergy: r.terminal_energy,
      hostiles: r.hostiles,
      creepsByRole: safeJson(r.roles_json, {}),
    })),
    totals: {
      creeps: snap.total_creeps,
      rooms: snap.total_rooms,
      ownedRooms: snap.owned_rooms,
    },
    global: {
      gcl: {
        level: snap.gcl_level,
        progress: snap.gcl_progress,
        progressTotal: snap.gcl_progress_total,
      },
      credits: snap.credits,
      ...(snap.pixels === null || snap.pixels === undefined ? {} : { pixels: snap.pixels }),
    },
    ts: snap.ts,
  };
}
