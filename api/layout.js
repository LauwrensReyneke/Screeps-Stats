// api/layout.js — one room's modular plan against what stands there now.
//
//   GET /api/layout?room=W57S22
//
// Returns the room's terrain, its structures now, its plan (bot lib.modplan,
// kept by lib.planstore in memory segment 40), and the difference: what is
// kept, what a rebuild removes (by phase, in the order lib.rebuild works),
// and what it builds. The dashboard's Layout view draws these as a map.
//
// Upstream calls are cached so opening rooms costs little against the Screeps
// rate limits: terrain forever (it never changes), the plan segment for five
// minutes (memory-segment GETs share 360 an hour with the stats poll), and a
// room's objects for 90 seconds. The token stays on the server.

const PLAN_SEGMENT = 40;
const PLAN_TTL_MS = 5 * 60_000;
const OBJECTS_TTL_MS = 90_000;

const terrainCache = new Map();
const objectsCache = new Map();
let planCache = null;

// ── Plan unpacking (mirror of the bot's lib.modplan pack format) ───────────
const CODE_TYPE = {
  S: 'spawn', E: 'extension', T: 'tower', s: 'storage', t: 'terminal', L: 'lab', f: 'factory',
  p: 'powerSpawn', n: 'nuker', o: 'observer', k: 'link', C: 'container', x: 'extractor', r: 'road', R: 'rampart',
};
const OFF = 35;
const up = (s, i) => s.charCodeAt(i) - OFF;
function pts(s) {
  const a = [];
  for (let i = 0; i + 1 < (s || '').length; i += 2) a.push({ x: up(s, i), y: up(s, i + 1) });
  return a;
}
function unpack(o) {
  if (!o || typeof o.s !== 'string') return null;
  const structures = [];
  for (let i = 0; i + 2 < o.s.length; i += 3) structures.push({ t: CODE_TYPE[o.s[i]] || '?', x: up(o.s, i + 1), y: up(o.s, i + 2) });
  return {
    v: o.v, structures,
    queen: pts(o.q)[0] || null, fillers: pts(o.f), upgrade: pts(o.u), minerTiles: pts(o.mc),
    hubLink: pts(o.hl)[0] || null, ffLink: pts(o.fl)[0] || null, ffContainer: pts(o.fc)[0] || null,
    controllerLink: pts(o.cl)[0] || null, labInputs: pts(o.li), ffLate: pts(o.fz),
    stats: o.st || {},
  };
}

// ── The difference (mirror of the bot's lib.empireAudit diff) ──────────────
const PHASE_OF = {
  extension: 'extensions', link: 'links', container: 'containers', tower: 'towers', lab: 'labs',
  spawn: 'spawns', factory: 'hub', powerSpawn: 'hub', nuker: 'hub', observer: 'hub',
  storage: 'storage', terminal: 'terminal',
};
const PHASES = ['clear', 'extensions', 'links', 'containers', 'towers', 'labs', 'spawns', 'hub', 'storage', 'terminal', 'cleanup'];
const COST = {
  spawn: 15000, extension: 3000, tower: 5000, storage: 30000, terminal: 100000, lab: 50000,
  factory: 100000, nuker: 100000, observer: 8000, powerSpawn: 100000, link: 5000, container: 5000, extractor: 5000,
  road: 300, rampart: 1,
};
const key = (x, y) => y * 50 + x;

function diff(current, plan) {
  const planned = new Map();
  const roads = new Set();
  const ramparts = new Set();
  for (const o of plan.structures) {
    const k = key(o.x, o.y);
    if (o.t === 'road') roads.add(k);
    else if (o.t === 'rampart') ramparts.add(k);
    else planned.set(k, o.t);
  }
  const stand = new Set();
  for (const p of [plan.queen, ...(plan.fillers || []), ...(plan.upgrade || [])]) if (p) stand.add(key(p.x, p.y));
  const remove = [];
  const keep = [];
  const here = new Map();
  for (const s of current) {
    const k = key(s.x, s.y);
    if (!here.has(k)) here.set(k, []);
    here.get(k).push(s.t);
    const want = planned.get(k);
    const add = (phase, why) => remove.push({ ...s, phase, why, cost: phase === 'clear' || phase === 'cleanup' ? 0 : (COST[s.t] || 0) });
    switch (s.t) {
      case 'controller': case 'extractor': continue;
      case 'road':
        if (want && want !== 'container') add('clear', `road on the plan's ${want}`);
        else if (!roads.has(k)) add('cleanup', 'road not in the plan');
        else keep.push(s);
        continue;
      case 'rampart':
        if (ramparts.has(k)) keep.push(s); else add('cleanup', 'rampart not in the plan');
        continue;
      case 'constructedWall':
        if (want) add('clear', `wall on the plan's ${want}`);
        else if (roads.has(k)) add('clear', 'wall on a planned road');
        else if (stand.has(k)) add('clear', 'wall on a stationary tile');
        continue;
      default:
        if (want === s.t) keep.push(s);
        else add(PHASE_OF[s.t] || 'cleanup', want ? `on the plan's ${want}` : 'not in the plan');
    }
  }
  // To build: planned structures with no structure of that type on the tile.
  const build = [];
  for (const o of plan.structures) {
    const h = here.get(key(o.x, o.y)) || [];
    if (h.includes(o.t)) continue;
    if (o.t === 'rampart' && h.includes('constructedWall')) continue;
    build.push(o);
  }
  const byPhase = {};
  for (const p of PHASES) byPhase[p] = { count: 0, cost: 0 };
  for (const r of remove) { byPhase[r.phase].count++; byPhase[r.phase].cost += r.cost; }
  let buildCost = 0;
  for (const b of build) if (b.t !== 'road' && b.t !== 'rampart') buildCost += COST[b.t] || 0;
  return { keep, remove, build, byPhase, buildCost };
}

// ── Upstream ────────────────────────────────────────────────────────────────
async function upstream(path) {
  const token = (process.env.SCREEPS_TOKEN || '').trim();
  const base = (process.env.SCREEPS_API_BASE_URL || 'https://screeps.com').replace(/\/$/, '');
  const r = await fetch(`${base}${path}`, { headers: { 'X-Token': token, Accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
  if (r.status === 429) throw Object.assign(new Error('Screeps API rate limit'), { status: 429 });
  if (!r.ok) throw Object.assign(new Error(`Screeps API ${r.status}`), { status: 502 });
  return r.json();
}

async function plans(shard) {
  if (planCache && Date.now() - planCache.t < PLAN_TTL_MS) return planCache.v;
  const j = await upstream(`/api/user/memory-segment?segment=${PLAN_SEGMENT}&shard=${encodeURIComponent(shard)}`);
  let v = {};
  try { v = j.data ? JSON.parse(j.data) : {}; } catch { v = {}; }
  planCache = { t: Date.now(), v };
  return v;
}

async function terrain(room, shard) {
  const k = `${shard}/${room}`;
  if (terrainCache.has(k)) return terrainCache.get(k);
  const j = await upstream(`/api/game/room-terrain?room=${encodeURIComponent(room)}&shard=${encodeURIComponent(shard)}&encoded=1`);
  const t = j.terrain && j.terrain[0] && j.terrain[0].terrain;
  if (typeof t !== 'string' || t.length !== 2500) throw Object.assign(new Error('no terrain'), { status: 502 });
  terrainCache.set(k, t);
  return t;
}

async function objects(room, shard) {
  const k = `${shard}/${room}`;
  const hit = objectsCache.get(k);
  if (hit && Date.now() - hit.t < OBJECTS_TTL_MS) return hit.v;
  const j = await upstream(`/api/game/room-objects?room=${encodeURIComponent(room)}&shard=${encodeURIComponent(shard)}`);
  const all = Array.isArray(j.objects) ? j.objects : [];
  const ctl = all.find((o) => o.type === 'controller');
  const owner = ctl && ctl.user;
  const NEUTRAL = { road: 1, container: 1, constructedWall: 1 };
  const v = {
    structures: all.filter((o) => o.type !== 'creep' && o.type !== 'powerCreep' && o.type !== 'constructionSite' &&
      o.type !== 'tombstone' && o.type !== 'ruin' && o.type !== 'energy' && o.type !== 'resource' &&
      o.type !== 'source' && o.type !== 'mineral' && o.type !== 'controller' &&
      ((owner && o.user === owner) || NEUTRAL[o.type]))
      .map((o) => ({ t: o.type, x: o.x, y: o.y })),
    sites: all.filter((o) => o.type === 'constructionSite' && (!owner || o.user === owner))
      .map((o) => ({ t: o.structureType, x: o.x, y: o.y, progress: o.progress || 0, total: o.progressTotal || 0 })),
    sources: all.filter((o) => o.type === 'source').map((o) => ({ x: o.x, y: o.y })),
    mineral: all.filter((o) => o.type === 'mineral').map((o) => ({ x: o.x, y: o.y, type: o.mineralType }))[0] || null,
    controller: ctl ? { x: ctl.x, y: ctl.y, level: ctl.level || 0 } : null,
  };
  objectsCache.set(k, { t: Date.now(), v });
  return v;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (!(process.env.SCREEPS_TOKEN || '').trim()) { res.status(502).json({ error: 'Server configuration error: missing credentials' }); return; }

  const room = String(req.query?.room || '');
  if (!/^[WE]\d{1,3}[NS]\d{1,3}$/.test(room)) { res.status(400).json({ error: 'room must look like W57S22' }); return; }
  const shard = process.env.SCREEPS_SHARD || 'shard0';

  try {
    const [allPlans, t, obj] = await Promise.all([plans(shard), terrain(room, shard), objects(room, shard)]);
    const raw = allPlans[room];
    const plan = raw && !raw.none ? unpack(raw) : null;
    res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60');
    res.status(200).json({
      room,
      terrain: t,
      current: obj.structures,
      sites: obj.sites,
      sources: obj.sources,
      mineral: obj.mineral,
      controller: obj.controller,
      plan,
      planNone: raw && raw.none ? (raw.why || {}) : null,
      diff: plan ? diff(obj.structures, plan) : null,
      phases: PHASES,
      fetchedAt: Date.now(),
    });
  } catch (err) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(err.status === 429 ? 429 : 502).json({ error: err.message || 'Upstream error' });
  }
}
