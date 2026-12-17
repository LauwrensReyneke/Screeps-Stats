// "Since you last looked": a small snapshot of the colony kept in the
// browser when you leave, compared with now when you come back.

const KEY = 'screeps-stats.seen.v1';

/** What is worth comparing, kept small. */
export function snapshotOf({ tick, alerts, rooms, gcl, settings, migration, unusual, levels }) {
  return {
    tick,
    alerts: alerts.filter((a) => a.level !== 'info').map((a) => a.title),
    rooms: Object.fromEntries(rooms.map((r) => [r.name, { level: levels[r.name], rcl: r.rcl }])),
    gcl: { level: gcl.level || 0, perHour: gcl.perHour || null },
    settings: settings || null,
    steps: Object.fromEntries((migration?.rooms || []).map((r) => [r.name, `${r.step}${r.phase ? `/${r.phase}` : ''}`])),
    unusual: unusual.map((u) => u.key),
  };
}

export function loadSeen() {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; }
}

export function saveSeen(snap) {
  try { localStorage.setItem(KEY, JSON.stringify({ ts: Date.now(), snap })); } catch { /* full or blocked: nothing to keep */ }
}

const RANK = { good: 0, warning: 1, critical: 2 };

/**
 * What changed between two snapshots, worst first.
 * @returns {{ tone: 'bad'|'good'|'info', text: string, room?: string, view?: string }[]}
 */
export function changesBetween(prev, now) {
  if (!prev || !now) return [];
  const out = [];
  const before = new Set(prev.alerts || []);
  const after = new Set(now.alerts || []);
  for (const t of after) if (!before.has(t)) out.push({ tone: 'bad', text: `New: ${t}` });
  for (const t of before) if (!after.has(t)) out.push({ tone: 'good', text: `Resolved: ${t}` });

  for (const [name, r] of Object.entries(now.rooms || {})) {
    const p = prev.rooms?.[name];
    if (!p) { out.push({ tone: 'good', text: `${name} is new`, room: name }); continue; }
    if (r.rcl > p.rcl) out.push({ tone: 'good', text: `${name} reached RCL ${r.rcl}`, room: name });
    if (RANK[r.level] > RANK[p.level]) out.push({ tone: 'bad', text: `${name} went from ${p.level === 'good' ? 'OK' : 'Watch'} to ${r.level === 'critical' ? 'Act' : 'Watch'}`, room: name });
    else if (RANK[r.level] < RANK[p.level]) out.push({ tone: 'good', text: `${name} is ${r.level === 'good' ? 'OK' : 'Watch'} again`, room: name });
  }

  if ((now.gcl?.level || 0) > (prev.gcl?.level || 0)) out.push({ tone: 'good', text: `GCL ${now.gcl.level} reached`, view: 'growth' });
  else if (now.gcl?.perHour && prev.gcl?.perHour) {
    const d = (now.gcl.perHour - prev.gcl.perHour) / prev.gcl.perHour;
    if (Math.abs(d) >= 0.1) out.push({ tone: d > 0 ? 'good' : 'bad', text: `GCL rate ${d > 0 ? 'up' : 'down'} ${Math.round(Math.abs(d) * 100)}%`, view: 'growth' });
  }

  for (const [k, v] of Object.entries(now.settings || {})) {
    if (prev.settings && prev.settings[k] !== v) out.push({ tone: 'info', text: `Setting ${k}: ${JSON.stringify(prev.settings[k])} → ${JSON.stringify(v)}`, view: 'controls' });
  }
  for (const [room, step] of Object.entries(now.steps || {})) {
    const p = prev.steps?.[room];
    if (p && p !== step) out.push({ tone: 'info', text: `${room} rebuild: ${p} → ${step}`, view: 'layout' });
  }
  const wasUnusual = new Set(prev.unusual || []);
  const n = (now.unusual || []).filter((k) => !wasUnusual.has(k)).length;
  if (n) out.push({ tone: 'info', text: `${n} new unusual movement${n === 1 ? '' : 's'} (below)` });

  const order = { bad: 0, info: 1, good: 2 };
  return out.sort((a, b) => order[a.tone] - order[b.tone]);
}
