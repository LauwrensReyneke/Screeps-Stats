// api/action.js — run one of a few fixed layout commands in the live game.
//
//   GET  /api/action                       -> { enabled, actions }
//   POST /api/action  { action, room }     -> { ok, sent }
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

const ACTIONS = {
  start: (room) => `layout.start('${room}')`,
  pause: (room) => `layout.pause('${room}')`,
  resume: (room) => `layout.resume('${room}')`,
  stop: (room) => `layout.stop('${room}')`,
  preview: (room) => `layout.preview('${room}')`,
  pauseAll: () => 'layout.pause()',
  resumeAll: () => 'layout.resume()',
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
    res.status(200).json({ enabled: enabled(req), actions: Object.keys(ACTIONS) });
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
  if (!ACTIONS[action]) { res.status(400).json({ error: `unknown action: ${action}` }); return; }
  if (NEEDS_ROOM[action] && !ROOM.test(room)) { res.status(400).json({ error: 'room must look like W57S22' }); return; }
  const expression = ACTIONS[action](room);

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
      res.status(502).json({ error: 'The Screeps token may not run console commands (it needs the console permission)' });
      return;
    }
    if (r.status === 429) { res.status(429).json({ error: 'Screeps console rate limit (360 an hour); try again shortly' }); return; }
    if (!r.ok || j.ok !== 1) { res.status(502).json({ error: j.error || `Screeps API ${r.status}` }); return; }
    console.log(`[action] sent ${expression}`);
    res.status(200).json({ ok: true, sent: expression });
  } catch (err) {
    res.status(502).json({ error: err.name === 'TimeoutError' ? 'Screeps API timeout' : 'Screeps API unreachable' });
  }
}
