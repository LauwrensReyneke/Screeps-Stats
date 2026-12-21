// What happened, and when, for marking on the time charts: deploys of the
// bot's code, settings changed, rebuilds moved a stage, levels gained. Cause
// beside effect.

import { msPerTick } from './derive.js';

export const EVENT_KINDS = {
  deploy: { label: 'Deploy', color: '#2a78d6' },
  setting: { label: 'Setting', color: '#6366f1' },
  rebuild: { label: 'Rebuild', color: '#0ea5e9' },
  level: { label: 'Level', color: '#10b981' },
};

/**
 * @returns {{ ts: number, label: string, kind: string, room?: string }[]} oldest first
 */
export function collectEvents({ data, history = [], roomSeries = {}, actions = [], deploys = [], since = 0 }) {
  const out = [];
  // Each deploy of the bot's code (bot CPU-32), at its deploy time.
  for (const d of deploys) {
    if (!d || !d.sha) continue;
    out.push({ ts: Number(d.ts), kind: 'deploy', label: `deploy ${d.sha}`, detail: d.subject || '' });
  }
  // GCL levels.
  for (let i = 1; i < history.length; i++) {
    if (history[i].gcl_level > history[i - 1].gcl_level) out.push({ ts: Number(history[i].ts), kind: 'level', label: `GCL ${history[i].gcl_level}` });
  }
  // Each room's rebuild stage and controller level.
  for (const [room, s] of Object.entries(roomSeries)) {
    for (let i = 1; i < s.length; i++) {
      const a = s[i - 1];
      const b = s[i];
      if (b.layout_stage && a.layout_stage && b.layout_stage !== a.layout_stage) {
        out.push({ ts: Number(b.ts), kind: 'rebuild', room, label: `${room} ${b.layout_stage}` });
      } else if (b.layout_phase && a.layout_phase && b.layout_phase !== a.layout_phase) {
        out.push({ ts: Number(b.ts), kind: 'rebuild', room, label: `${room} ${b.layout_phase}` });
      }
      if (b.rcl > a.rcl && a.rcl > 0) out.push({ ts: Number(b.ts), kind: 'level', room, label: `${room} RCL ${b.rcl}` });
    }
  }
  // Settings and rebuild commands sent from the dashboard.
  for (const a of actions) {
    if (!a.ok) continue;
    const short = a.expression.replace(/^strategy\./, '').replace(/^layout\./, 'layout ');
    out.push({ ts: Number(a.ts), kind: a.expression.startsWith('layout') ? 'rebuild' : 'setting', label: short });
  }
  // A settings change made at the console, placed by its tick.
  const st = data?.global?.strategy;
  const tickMs = msPerTick(history);
  if (st?.at && st.last && tickMs && data.tick) {
    const ts = Date.now() - (data.tick - st.at) * tickMs;
    if (!out.some((e) => e.kind === 'setting' && Math.abs(e.ts - ts) < 5 * 60_000)) out.push({ ts, kind: 'setting', label: st.last });
  }
  return out.filter((e) => e.ts >= since).sort((a, b) => a.ts - b.ts);
}
