// server.js — Local development server
// Mimics Vercel's serverless function runtime for api/*.js handlers.
// Reads .env automatically. Run with: node server.js
//
// Endpoints served:
//   GET /api/health
//   GET /api/stats
//   GET /api/history
//   GET /api/layout?room=<name>
//   GET /api/summary[?range=6h&format=text]
//
// History recorder: the stats handler only persists a snapshot when something
// asks for /api/stats, so with no dashboard open the history had gaps of hours
// to days (2026-12-11 17:20 to 12-13 11:26). This server asks for it itself
// every STATS_POLL_MS (default 2 minutes; 0 turns it off). Local only: Vercel
// has no long-running process.
//
// Push alerts: with NOTIFY_URL set (an ntfy topic such as
// https://ntfy.sh/<your-topic>, or any URL that takes a plain-text POST),
// each poll posts every alert that has turned to Act since the last one, so a
// phone hears about it with no dashboard open. Off when unset.

import 'dotenv/config';
import express from 'express';

// Game actions (api/action.js) run only on this local server, not on a
// deployed copy unless it sets GAME_ACTIONS_KEY.
process.env.SCREEPS_STATS_LOCAL = '1';

const app = express();
const PORT = process.env.PORT || 8080;
const STATS_POLL_MS = process.env.STATS_POLL_MS === undefined ? 120_000 : Number(process.env.STATS_POLL_MS);

// A response that goes nowhere: the handler persists the snapshot itself.
function silentRes(onDone) {
  const res = {
    statusCode: 200,
    setHeader() { return res; },
    status(code) { res.statusCode = code; return res; },
    json(body) { onDone(res.statusCode, body); return res; },
    end() { onDone(res.statusCode, null); return res; },
  };
  return res;
}

// Alerts already pushed, by key, with when last seen: one push per alert
// while it lasts, again only after it has been gone NOTIFY_FORGET_MS.
const NOTIFY_URL = (process.env.NOTIFY_URL || '').trim();
const NOTIFY_FORGET_MS = 6 * 3_600_000;
const pushed = new Map();

async function pushAlerts(summary) {
  if (!NOTIFY_URL) return;
  const body = await new Promise((resolve) => {
    const res = silentRes((code, b) => resolve(code < 400 ? b : null));
    res.send = (b) => { resolve(b); return res; };
    Promise.resolve(summary({ method: 'GET', query: { range: '1h' }, headers: {} }, res)).catch(() => resolve(null));
  });
  const alerts = (body?.alerts || []).filter((a) => a.level === 'critical');
  const now = Date.now();
  const live = new Set();
  for (const a of alerts) {
    const key = `${a.room || ''}|${a.title}`;
    live.add(key);
    const first = !pushed.has(key);
    pushed.set(key, now);
    if (!first) continue;
    try {
      await fetch(NOTIFY_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain; charset=utf-8', Title: 'Screeps: act now', Priority: 'high', Tags: 'warning' },
        body: `${a.title}${a.detail ? `\n${a.detail}` : ''}`,
        signal: AbortSignal.timeout(8000),
      });
    } catch (err) {
      console.warn('[notify] push failed:', err.message);
    }
  }
  for (const [k, at] of pushed) if (!live.has(k) && now - at > NOTIFY_FORGET_MS) pushed.delete(k);
}

function startRecorder(stats, summary) {
  if (!(STATS_POLL_MS > 0)) return;
  let running = false;
  const poll = async () => {
    if (running) return;
    running = true;
    try {
      await stats({ method: 'GET', query: {}, headers: {} }, silentRes((code, body) => {
        if (code >= 400) console.warn(`[recorder] /api/stats ${code}: ${body?.error || ''}`);
      }));
      await pushAlerts(summary);
    } catch (err) {
      console.warn('[recorder] poll failed:', err.message);
    } finally {
      running = false;
    }
  };
  setInterval(poll, STATS_POLL_MS);
  poll();
  console.log(`  ⏺   Recording history every ${Math.round(STATS_POLL_MS / 1000)}s (STATS_POLL_MS)`);
  if (NOTIFY_URL) console.log('  🔔  Pushing new Act alerts to NOTIFY_URL');
}

// ── Lazy-import each handler (ESM dynamic import) ────────────────────────────

async function loadHandlers() {
  const [health, stats, history, layout, action, summary] = await Promise.all([
    import('./api/health.js'),
    import('./api/stats.js'),
    import('./api/history.js'),
    import('./api/layout.js'),
    import('./api/action.js'),
    import('./api/summary.js'),
  ]);
  return {
    health:  health.default,
    stats:   stats.default,
    history: history.default,
    layout:  layout.default,
    action:  action.default,
    summary: summary.default,
  };
}

// ── Wrap Express req/res into Vercel-style req/res ───────────────────────────
// Vercel's Node runtime uses the raw Node http.IncomingMessage / ServerResponse,
// but adds `req.query` (already provided by Express) and `res.status().json()`.
// Express provides both of those natively, so no extra wrapping is needed.

// ── Routes ───────────────────────────────────────────────────────────────────

loadHandlers().then(({ health, stats, history, layout, action, summary }) => {
  app.use(express.json({ limit: '4kb' }));
  app.all('/api/health',    (req, res) => health(req, res));
  app.all('/api/stats',     (req, res) => stats(req, res));
  app.all('/api/history',   (req, res) => history(req, res));
  app.all('/api/layout',    (req, res) => layout(req, res));
  app.all('/api/action',    (req, res) => action(req, res));
  app.all('/api/summary',   (req, res) => summary(req, res));

  // 404 for any other /api/* route
  app.all('/api/*path', (req, res) => {
    res.status(404).json({ error: `No handler for ${req.method} ${req.path}` });
  });

  // Express 5 hands a failed listen to this callback instead of throwing:
  // without the check, a port still held by an old server printed the banner
  // below and left this one running, not listening, with the old code
  // answering every request.
  app.listen(PORT, (err) => {
    if (err) {
      console.error(`\n  ✖  Port ${PORT} is in use (${err.code || err.message}). Another API server is still running:`);
      console.error(`     lsof -nP -iTCP:${PORT} -sTCP:LISTEN   then stop that process, or run with PORT=8081.\n`);
      process.exit(1);
    }
    console.log('');
    console.log('  🤖  Screeps Stats — local API server');
    console.log(`  ➜   http://localhost:${PORT}/api/health`);
    console.log(`  ➜   http://localhost:${PORT}/api/stats`);
    console.log(`  ➜   http://localhost:${PORT}/api/history`);
    console.log(`  ➜   http://localhost:${PORT}/api/layout?room=W1N1`);
    console.log(`  ➜   http://localhost:${PORT}/api/action  (POST: start/pause/resume/stop a room's rebuild)`);
    console.log(`  ➜   http://localhost:${PORT}/api/summary?format=text  (the colony for an agent)`);
    console.log('');
    console.log('  Frontend (Vite):  http://localhost:8000');
    console.log('');

    // Warn about missing required env vars
    if (!process.env.SCREEPS_TOKEN) {
      console.warn('  ⚠  SCREEPS_TOKEN is not set — edit .env and restart');
    }
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      console.info('  ℹ  BLOB_READ_WRITE_TOKEN not set — using local SQLite history at data/screeps-history.db');
    }
    startRecorder(stats, summary);
  });
}).catch((err) => {
  console.error('Failed to load API handlers:', err);
  process.exit(1);
});

