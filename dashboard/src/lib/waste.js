// Waste: what the colony loses, in energy and in CPU, and to what. Pure
// functions over the stats frame. Energy and CPU are never ranked together:
// they are different units.
//
// Two kinds:
//   lost      gone for nothing: energy left in the sources, decaying on the
//             ground, in creeps that died early, lost in links, unaccounted;
//             CPU a full bucket threw away, idle creeps.
//   overhead  the price of running: terminal freight, repairs; measuring
//             stats, end-of-tick Memory writes, creep CPU above the floor.

// The bot writes a stats frame every 20 ticks; statsCollect runs on those.
export const STATS_INTERVAL = 20;
// One game action costs 0.2 CPU: a creep can't run for less (docs/kb HANDOFF §1).
export const INTENT_FLOOR = 0.2;

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** True when the bot reports the ECO-37 waste fields. */
export function wasteMeasured(data) {
  return !!data?.global?.waste || (data?.rooms || []).some((r) => r.owned && r.harvestCap !== null && r.harvestCap !== undefined);
}

/**
 * Per owned room: energy a tick the sources could give, what was harvested,
 * and what was lost and to what.
 */
export function roomWaste(data) {
  const ledger = data?.global?.energy?.rooms || {};
  return (data?.rooms || []).filter((r) => r.owned).map((r) => {
    const e = ledger[r.name] || {};
    const cap = r.harvestCap ?? null;
    const harvest = num(e.harvest);
    const decay = num(r.decay);
    const unharvested = cap === null ? null : Math.max(0, cap - harvest);
    const other = Math.max(0, num(e.other) - decay);
    const linkLoss = num(e.linkLoss);
    const total = (unharvested || 0) + decay + other + linkLoss;
    return {
      name: r.name, rcl: r.rcl, cap, harvest, unharvested, decay, other, linkLoss, total,
      dropped: num(r.dropped), harvestShare: cap ? Math.min(1, harvest / cap) : null,
      sources: r.sources ?? null,
    };
  }).sort((a, b) => b.total - a.total);
}

/**
 * The whole picture.
 * @returns {{
 *   measured: boolean,
 *   energy: { potential: number|null, lost: number, overhead: number, items: object[] },
 *   cpu: { used: number, lost: number, overhead: number, items: object[] },
 *   rooms: object[], idle: object[], early: object|null,
 * }}
 */
export function wasteReport(data, { avgCpu = null, history = null } = {}) {
  const measured = wasteMeasured(data);
  const e = data?.global?.energy?.total || {};
  const w = data?.global?.waste || null;
  const rooms = roomWaste(data);

  // ── energy ───────────────────────────────────────────────────────────────
  const cap = rooms.some((r) => r.cap !== null) ? rooms.reduce((n, r) => n + (r.cap || 0), 0) : null;
  const unharvested = rooms.some((r) => r.unharvested !== null) ? rooms.reduce((n, r) => n + (r.unharvested || 0), 0) : null;
  const decay = rooms.reduce((n, r) => n + r.decay, 0);
  const other = Math.max(0, num(e.other) - decay);
  const worstRooms = (key) => rooms.filter((r) => (r[key] || 0) >= 0.5).sort((a, b) => b[key] - a[key]).slice(0, 3).map((r) => r.name);

  const energyItems = [
    {
      key: 'unharvested', kind: 'lost', label: 'Left in the sources', perTick: unharvested, measured: unharvested !== null,
      why: 'Source energy that regenerates before it is harvested: a source with no miner, a miner too small, or one that walks away.',
      rooms: worstRooms('unharvested'),
    },
    {
      key: 'other', kind: 'lost', label: 'Unaccounted', perTick: other, measured: true,
      why: 'Harvested but neither spent, banked nor named by the ledger: energy in containers and extensions, spills, creeps carrying it when they die. Should sit near zero.',
      rooms: worstRooms('other'),
    },
    {
      key: 'linkLoss', kind: 'lost', label: 'Link losses', perTick: num(e.linkLoss), measured: true,
      why: 'Links lose 3% of what they send. Fewer, fuller sends lose the same; only carrying less through links saves it.',
      rooms: worstRooms('linkLoss'),
    },
    {
      key: 'decay', kind: 'lost', label: 'Decaying on the ground', perTick: decay, measured: measured,
      why: 'Dropped piles lose ceil(amount / 1000) a tick: overflowing containers, a backed-up link, a miner without a container.',
      rooms: worstRooms('decay'),
    },
    {
      key: 'early', kind: 'lost', label: 'Creeps that died early', perTick: w ? num(w.early?.energy) : null, measured: !!w,
      why: 'Body energy of the life a creep had left when it was killed, recycled or suicided.',
      roles: w ? Object.entries(w.early?.roles || {}).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v} ${k}`) : [],
    },
    {
      key: 'freight', kind: 'overhead', label: 'Terminal freight', perTick: num(e.freight), measured: true,
      why: 'Energy a terminal send costs, by distance. Shipping less often, or to nearer rooms, saves it.',
    },
    {
      key: 'repair', kind: 'overhead', label: 'Repairs', perTick: num(e.repair) + num(e.towerRepair), measured: true,
      why: 'Roads, containers and ramparts decaying. Fewer roads off the main paths, and ramparts held at their target, save it.',
    },
  ];
  for (const i of energyItems) if (!(i.perTick >= 0.5)) i.rooms = [];
  const lostEnergy = energyItems.filter((i) => i.kind === 'lost').reduce((n, i) => n + (i.perTick || 0), 0);
  const overheadEnergy = energyItems.filter((i) => i.kind === 'overhead').reduce((n, i) => n + (i.perTick || 0), 0);
  // What the colony could have had: the sources at full use plus what came in otherwise.
  const income = num(e.remote) + num(e.received) + num(e.bought);
  const potential = cap !== null ? cap + income : (num(e.in) || null);

  // ── CPU ──────────────────────────────────────────────────────────────────
  // Over the range when there is history: one frame is one sampled tick,
  // and a role's CPU swings by half from tick to tick.
  const overFloor = (roles) => Object.values(roles || {}).reduce((n, r) => n + Math.max(0, num(r.cpuPer) - INTENT_FLOOR) * num(r.count), 0);
  const rows = (history || []).filter((r) => r.roles_cpu && Object.keys(r.roles_cpu).length);
  const aboveFloor = rows.length ? rows.reduce((n, r) => n + overFloor(r.roles_cpu), 0) / rows.length : overFloor(data?.roles);
  const idleRoles = w ? Object.entries(w.idle || {}).map(([role, v]) => ({
    role, creeps: v.runs, idle: v.idle, share: v.runs ? v.idle / v.runs : 0, cpu: v.idleCpu,
  })).filter((r) => r.creeps > 0).sort((a, b) => b.cpu - a.cpu) : [];
  const idleCpu = w ? idleRoles.reduce((n, r) => n + r.cpu, 0) : null;
  // phases: [{ name, duration }] from the API, or { name: cpu }.
  const ph = data?.phases;
  const statsPhase = Array.isArray(ph) ? ph.find((p) => p.name === 'statsCollect')?.duration : ph?.statsCollect;
  const statsCpu = num(statsPhase) / STATS_INTERVAL;

  const cpuItems = [
    {
      key: 'idle', kind: 'lost', label: 'Idle creeps', perTick: idleCpu, measured: !!w,
      why: 'Creep runs that neither moved nor acted. Each one still costs its Memory read and its checks; a creep with nothing to do is one too many.',
      roles: idleRoles.slice(0, 3).map((r) => `${r.role} ${Math.round(r.share * 100)}%`),
    },
    {
      key: 'overflow', kind: 'lost', label: 'Thrown away at a full bucket', perTick: w ? num(w.cpuOverflow) : null, measured: !!w,
      why: 'CPU left unused while the bucket was full and no pixel was made. Spend it (remote mining) or make pixels.',
    },
    {
      key: 'aboveFloor', kind: 'overhead', label: 'Creep CPU above the 0.2 floor', perTick: aboveFloor, measured: true,
      why: 'What creeps cost beyond one action each: pathing, searching, deciding. Bigger bodies and fewer trips cut it.',
    },
    {
      key: 'endOfTick', kind: 'overhead', label: 'End-of-tick Memory writes', perTick: num(data?.cpu?.overhead), measured: true,
      why: 'Memory is serialised every tick; its size is the cost. Keep caches in global, not Memory.',
    },
    {
      key: 'stats', kind: 'overhead', label: 'Collecting these stats', perTick: statsCpu, measured: true,
      why: `The stats frame is built every ${STATS_INTERVAL} ticks; this is its cost spread over them.`,
    },
  ];
  const lostCpu = cpuItems.filter((i) => i.kind === 'lost').reduce((n, i) => n + (i.perTick || 0), 0);
  const overheadCpu = cpuItems.filter((i) => i.kind === 'overhead').reduce((n, i) => n + (i.perTick || 0), 0);

  const byPerTick = (a, b) => (b.perTick ?? -1) - (a.perTick ?? -1);
  return {
    measured,
    // capKnown: potential is the sources' capacity; otherwise it is what came in.
    energy: { potential, capKnown: cap !== null, harvest: num(e.harvest), lost: lostEnergy, overhead: overheadEnergy, items: energyItems.sort(byPerTick) },
    cpu: { used: avgCpu ?? num(data?.cpu?.used), lost: lostCpu, overhead: overheadCpu, items: cpuItems.sort(byPerTick) },
    rooms,
    idle: idleRoles,
    early: w ? w.early : null,
  };
}

/** Energy lost a tick over the range, from history metrics (ECO-37 rows only). */
export function wasteSeries(history) {
  const pts = (history || []).filter((r) => r.metrics && r.metrics.energy_other !== undefined);
  const s = (key, f = (m) => m[key]) => pts.map((r) => [Number(r.ts), Number.isFinite(f(r.metrics)) ? +f(r.metrics).toFixed(2) : null]);
  return {
    energy: [
      { key: 'unharvested', name: 'Left in sources', data: s('waste_unharvested') },
      { key: 'other', name: 'Unaccounted', data: s('', (m) => Math.max(0, (m.energy_other || 0) - (m.waste_decay || 0))) },
      { key: 'linkLoss', name: 'Link losses', data: s('energy_linkLoss') },
      { key: 'decay', name: 'Decay', data: s('waste_decay') },
      { key: 'early', name: 'Early deaths', data: s('waste_early') },
    ].filter((x) => x.data.some(([, v]) => v !== null)),
    cpu: [
      { key: 'idle', name: 'Idle creeps', data: s('waste_idleCpu') },
      { key: 'overflow', name: 'Full bucket', data: s('waste_cpuOverflow') },
    ].filter((x) => x.data.some(([, v]) => v !== null)),
  };
}
