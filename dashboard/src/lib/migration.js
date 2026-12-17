// The modular layout migration (bot lib.rebuild, LAY-04/05): where each room
// stands, what is left, how fast it is going, and whether it has stalled.
// Pure functions over the stats frame and the per-room history.

// The rebuild's removal order (lib.rebuild phases).
export const PHASES = ['clear', 'extensions', 'links', 'containers', 'towers', 'labs', 'spawns', 'hub', 'storage', 'terminal', 'cleanup'];
export const PHASE_LABEL = {
  clear: 'Clear', extensions: 'Extensions', links: 'Links', containers: 'Containers', towers: 'Towers', labs: 'Labs',
  spawns: 'Spawns', hub: 'Hub', storage: 'Storage', terminal: 'Terminal', cleanup: 'Cleanup',
};

// The steps a person follows, from the bot's stages.
export const STEPS = [
  { key: 'waiting', label: 'Waiting for a plan' },
  { key: 'planned', label: 'Planned' },
  { key: 'banking', label: 'Banking energy' },
  { key: 'moving', label: 'Moving' },
  { key: 'done', label: 'Done' },
];
export const ACTIVE_STAGES = ['staging', 'deconstructing', 'rebuilding'];

// A moving room with nothing changed for this long has stalled.
export const STALL_MS = 2 * 3_600_000;

export function stepOf(l) {
  if (!l || l.plan === 'pending' || l.plan === 'none') return 'waiting';
  if (l.stage === 'verified') return 'done';
  if (l.stage === 'staging') return 'banking';
  if (l.stage === 'deconstructing' || l.stage === 'rebuilding') return 'moving';
  return 'planned';
}
const stepOfStage = (stage) => stepOf(stage ? { stage, plan: 'ready' } : null);

/**
 * Progress through the range from a room's history: when its rebuild state
 * last changed, how many structures it has moved since the start of the
 * range, and its rate.
 */
function progressOf(series, now) {
  const pts = (series || []).filter((p) => p.layout_stage !== null && p.layout_stage !== undefined);
  if (!pts.length) return { since: null, moved: null, perHour: null, steps: [] };
  const last = pts.at(-1);
  const key = (p) => `${p.layout_stage}|${p.layout_phase}|${p.layout_moving}`;
  let since = Number(pts[0].ts);
  for (let i = pts.length - 1; i > 0; i--) {
    if (key(pts[i]) !== key(pts[i - 1])) { since = Number(pts[i].ts); break; }
  }
  const first = pts.find((p) => Number.isFinite(p.layout_moving));
  const moved = first && Number.isFinite(last.layout_moving) ? first.layout_moving - last.layout_moving : null;
  const hours = (Number(last.ts) - Number(first?.ts ?? last.ts)) / 3_600_000;
  return {
    since,
    unchangedMs: now - since,
    moved,
    perHour: moved !== null && hours >= 0.5 ? moved / hours : null,
    steps: pts.map((p) => ({ ts: Number(p.ts), step: stepOfStage(p.layout_stage), moving: p.layout_moving })),
  };
}

/**
 * The whole migration.
 * @returns {{ rooms: object[], totals: object, alerts: object[], next: object|null, pilot: object|null }}
 */
export function migrationReport(data, roomSeries = {}, now = Date.now()) {
  const owned = (data?.rooms || []).filter((r) => r.owned);
  const rooms = owned.map((r) => {
    const l = r.layout || null;
    const step = stepOf(l);
    const phases = l?.phases || null;
    const left = phases ? PHASES.reduce((n, p) => n + (phases[p] || 0), 0) : (l?.moving ?? null);
    const prog = progressOf(roomSeries[r.name], now);
    const active = step === 'banking' || step === 'moving';
    const stalled = step === 'moving' && !l?.paused && prog.since !== null && prog.unchangedMs >= STALL_MS;
    const etaMs = step === 'moving' && prog.perHour > 0 && l?.moving ? (l.moving / prog.perHour) * 3_600_000 : null;
    return {
      name: r.name, rcl: r.rcl, step, active, stage: l?.stage || null, phase: l?.phase || null, paused: !!l?.paused,
      note: l?.note || null, manual: l?.manual || null, score: l?.score ?? null,
      moving: l?.moving ?? null, moveEnergy: l?.moveEnergy ?? l?.planStats?.moveCost ?? null, phases, left,
      cpuBefore: l?.cpuBefore ?? null, cpuNow: l?.cpuNow ?? null,
      unchangedMs: prog.since !== null ? prog.unchangedMs : null, moved: prog.moved, perHour: prog.perHour, etaMs, stalled,
      history: prog.steps,
    };
  });

  const order = { moving: 0, banking: 1, planned: 2, waiting: 3, done: 4 };
  rooms.sort((a, b) => order[a.step] - order[b.step]
    || (a.step === 'planned' ? (a.moveEnergy ?? Infinity) - (b.moveEnergy ?? Infinity) : 0)
    || a.name.localeCompare(b.name));

  const count = (s) => rooms.filter((r) => r.step === s).length;
  const notDone = rooms.filter((r) => r.step !== 'done');
  const byPhase = Object.fromEntries(PHASES.map((p) => [p, rooms.reduce((n, r) => n + (r.phases?.[p] || 0), 0)]));
  const totals = {
    rooms: rooms.length,
    done: count('done'), moving: count('moving'), banking: count('banking'), planned: count('planned'), waiting: count('waiting'),
    energyLeft: notDone.reduce((n, r) => n + (r.moveEnergy || 0), 0),
    structuresLeft: notDone.reduce((n, r) => n + (r.left || 0), 0),
    byPhase,
    paused: !!data?.global?.layout?.paused,
    auto: !!data?.global?.layout?.auto,
    planning: data?.global?.layout?.planning || null,
  };

  const next = rooms.find((r) => r.step === 'planned') || null;
  const pilots = rooms.filter((r) => r.cpuBefore !== null && r.cpuNow !== null);
  const pilot = pilots.length ? {
    rooms: pilots.map((r) => r.name),
    delta: pilots.reduce((n, r) => n + (r.cpuNow - r.cpuBefore), 0),
  } : null;

  const hours = (ms) => `${(ms / 3_600_000).toFixed(ms < 36_000_000 ? 1 : 0)}h`;
  const alerts = [];
  for (const r of rooms) {
    if (r.stalled) {
      alerts.push({ level: 'warning', title: `${r.name} rebuild stalled`, view: 'layout',
        detail: `${r.phase || r.stage} phase, ${r.moving ?? '?'} structures left, nothing changed for ${hours(r.unchangedMs)}${r.note ? ` · ${r.note}` : ''}` });
    }
    if (r.manual) alerts.push({ level: 'warning', title: `${r.name} rebuild needs a person`, detail: r.manual, view: 'layout' });
    if (r.active && r.paused) alerts.push({ level: 'info', title: `${r.name} rebuild paused`, detail: `${r.phase || r.stage} phase`, view: 'layout' });
  }
  if (pilot && pilot.delta > 0.2) {
    alerts.push({ level: 'warning', title: 'Rebuild pilot: creep CPU up', view: 'layout',
      detail: `+${pilot.delta.toFixed(2)} CPU in ${pilot.rooms.join(', ')} since the rebuild began: hold the rollout` });
  }

  return { rooms, totals, alerts, next, pilot };
}
