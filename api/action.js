// api/action.js — run one of a few fixed commands in the live game.
//
//   GET  /api/action                       -> { enabled, actions }
//   GET  /api/action?log=1                 -> the same, and the last changes sent
//   POST /api/action  { action, room }     -> { ok, sent }      layout.* (rebuilds)
//   POST /api/action  { action: 'set', key, value }             strategy.set (OPS-01)
//   POST /api/action  { action: 'reset', key? }                 strategy.reset
//   POST /api/action  { action: 'preset', name }                strategy.preset
//
// Strategy settings are checked against dashboard/src/lib/strategy.js (the
// key from a fixed list, the value a boolean or a number in range, or null
// where allowed) before a command is built; the bot checks them again. Every
// command sent, or refused by the game, is logged (api/_db.js actions).
//
// The command goes through the Screeps console API (POST /api/user/console),
// which runs it on the bot's next tick, where the bot's `layout` console
// object (lib.rebuild) does the work and its own safety gates apply.
//
// Only the actions below, with a validated room name, are ever sent: never
// an expression from the request. They are enabled on the local server
// (server.js sets SCREEPS_STATS_LOCAL); a deployed copy needs
// GAME_ACTIONS_KEY set and the same key in an X-Actions-Key header, so a
// public dashboard can't start rebuilds.

import { validate, SETTING, PRESET } from '../dashboard/src/lib/strategy.js';
import { logAction, queryActions } from './_db.js';

const ACTIONS = {
  start: (room) => `layout.start('${room}')`,
  pause: (room) => `layout.pause('${room}')`,
  resume: (room) => `layout.resume('${room}')`,
  stop: (room) => `layout.stop('${room}')`,
  preview: (room) => `layout.preview('${room}')`,
  pauseAll: () => 'layout.pause()',
  resumeAll: () => 'layout.resume()',
};

// Strategy commands: built only from a listed key or preset and a checked
// value, never from text in the request. Each returns the expression or
// { error }.
const STRATEGY = {
  set: (b) => {
    const key = String(b.key || '');
    if (!SETTING[key]) return { error: `unknown setting: ${key}` };
    const v = validate(key, b.value);
    if (v.error) return v;
    return { expression: `strategy.set('${key}', ${JSON.stringify(v.value)})`, args: { key, value: v.value } };
  },
  reset: (b) => {
    if (b.key === undefined || b.key === null || b.key === '') return { expression: 'strategy.reset()', args: {} };
    const key = String(b.key);
    if (!SETTING[key]) return { error: `unknown setting: ${key}` };
    return { expression: `strategy.reset('${key}')`, args: { key } };
  },
  preset: (b) => {
    const name = String(b.name || '');
    if (!PRESET[name]) return { error: `unknown preset: ${name}` };
    return { expression: `strategy.preset('${name}')`, args: { name } };
  },
};
const NEEDS_ROOM = { start: true, pause: true, resume: true, stop: true, preview: true };
const ROOM = /^[WE]\d{1,3}[NS]\d{1,3}$/;

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

function enabled(req) {
  if (process.env.SCREEPS_STATS_LOCAL === '1') {
    // Only from this machine: the local server listens on every interface.
    return LOOPBACK.has(req.socket?.remoteAddress || '');
  }
  const key = (process.env.GAME_ACTIONS_KEY || '').trim();
  return !!key && req.headers?.['x-actions-key'] === key;
}

/**
 * Not a cross-site request: JSON only (a browser must ask before sending it
 * cross-origin, and nothing here says yes), and if the browser names an
 * origin, a local one.
 */
function sameSite(req) {
  if (!String(req.headers?.['content-type'] || '').includes('application/json')) return false;
  const origin = req.headers?.origin;
  if (!origin || process.env.SCREEPS_STATS_LOCAL !== '1') return true;
  return /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin);
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { return {}; } }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { return {}; }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') {
    const out = { enabled: enabled(req), actions: [...Object.keys(ACTIONS), ...Object.keys(STRATEGY)] };
    if (req.query?.log) {
      try { out.log = await queryActions({ limit: Number(req.query.limit) || 30 }); } catch { out.log = []; }
    }
    res.status(200).json(out);
    return;
  }
  if (req.method !== 'POST') { res.status(405).json({ error: 'GET or POST' }); return; }
  if (!sameSite(req)) { res.status(403).json({ error: 'JSON requests from the dashboard only' }); return; }
  if (!enabled(req)) {
    res.status(403).json({ error: 'Game actions are off on this server (local server only, or set GAME_ACTIONS_KEY)' });
    return;
  }
  const token = (process.env.SCREEPS_TOKEN || '').trim();
  if (!token) { res.status(502).json({ error: 'Server configuration error: missing credentials' }); return; }

  const body = await readBody(req);
  const action = String(body.action || '');
  const room = String(body.room || '');
  let expression;
  let args;
  if (STRATEGY[action]) {
    const built = STRATEGY[action](body);
    if (built.error) { res.status(400).json({ error: built.error }); return; }
    ({ expression, args } = built);
  } else {
    if (!ACTIONS[action]) { res.status(400).json({ error: `unknown action: ${action}` }); return; }
    if (NEEDS_ROOM[action] && !ROOM.test(room)) { res.status(400).json({ error: 'room must look like W57S22' }); return; }
    expression = ACTIONS[action](room);
    args = NEEDS_ROOM[action] ? { room } : {};
  }
  // The log is a record, not a gate: a failed write never stops the command.
  const log = (ok, error = null) => logAction({ action, args, expression, ok, error }).catch((e) => console.warn('[action] log failed:', e.message));

  const base = (process.env.SCREEPS_API_BASE_URL || 'https://screeps.com').replace(/\/$/, '');
  const shard = process.env.SCREEPS_SHARD || 'shard0';
  try {
    const r = await fetch(`${base}/api/user/console`, {
      method: 'POST',
      headers: { 'X-Token': token, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ expression, shard }),
      signal: AbortSignal.timeout(8000),
    });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 || r.status === 403) {
      await log(false, 'token lacks the console permission');
      res.status(502).json({ error: 'The Screeps token may not run console commands (it needs the console permission)' });
      return;
    }
    if (r.status === 429) { await log(false, 'rate limited'); res.status(429).json({ error: 'Screeps console rate limit (360 an hour); try again shortly' }); return; }
    if (!r.ok || j.ok !== 1) { await log(false, j.error || `Screeps API ${r.status}`); res.status(502).json({ error: j.error || `Screeps API ${r.status}` }); return; }
    console.log(`[action] sent ${expression}`);
    await log(true);
    res.status(200).json({ ok: true, sent: expression });
  } catch (err) {
    res.status(502).json({ error: err.name === 'TimeoutError' ? 'Screeps API timeout' : 'Screeps API unreachable' });
  }
}
