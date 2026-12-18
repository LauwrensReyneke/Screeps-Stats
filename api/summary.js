// api/summary.js — the colony in one response, for an agent deciding what to do.
//
//   GET /api/summary                 JSON, rates over the last 6h
//   GET /api/summary?range=24h       1h | 6h | 24h | 7d | 30d
//   GET /api/summary?format=text     the same as plain text, look-at-first on top
//
// Built from the dashboard's own functions (dashboard/src/lib/summary.js), so
// what it says is what the dashboard shows. The live frame comes through
// /api/stats (its cache and the history it records), the rates from the
// stored history.

import statsHandler from './stats.js';
import { queryRange, queryRoomsRange, queryCompare, queryImpacts } from './_db.js';
import { buildSummary, summaryText } from '../dashboard/src/lib/summary.js';

const RANGES = { '1h': 3_600_000, '6h': 6 * 3_600_000, '24h': 24 * 3_600_000, '7d': 7 * 86_400_000, '30d': 30 * 86_400_000 };

// The stats handler answers a response object; this one keeps what it says.
function captureStats(req) {
  return new Promise((resolve) => {
    let code = 200;
    const res = {
      setHeader() { return res; },
      status(c) { code = c; return res; },
      json(body) { resolve({ code, body }); return res; },
      end() { resolve({ code, body: null }); return res; },
    };
    Promise.resolve(statsHandler({ method: 'GET', query: req.query?.force ? { force: '1' } : {}, headers: {} }, res))
      .catch((err) => resolve({ code: 502, body: { error: err.message } }));
  });
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const rangeKey = RANGES[req.query?.range] ? req.query.range : '6h';
  const since = Date.now() - RANGES[rangeKey];

  const stats = await captureStats(req);
  if (stats.code >= 400 || !stats.body) {
    res.status(stats.code >= 400 ? stats.code : 502).json({ error: stats.body?.error || 'No stats frame' });
    return;
  }

  let history = [];
  let roomSeries = {};
  let compare = null;
  let impacts = null;
  try {
    const [g, r, c, im] = await Promise.all([
      queryRange({ since, points: 240 }),
      queryRoomsRange({ since, points: 120 }),
      queryCompare().catch(() => null),
      queryImpacts().catch(() => null),
    ]);
    history = g.rows || [];
    roomSeries = r.rooms || {};
    compare = c;
    impacts = im;
  } catch (err) {
    // Rates need history; the live picture does not.
    console.error('[api/summary] history query failed:', err.message);
  }

  let summary;
  try {
    summary = buildSummary({ data: stats.body, history, roomSeries, range: rangeKey, compare, impacts });
  } catch (err) {
    console.error('[api/summary] build failed:', err);
    res.status(500).json({ error: 'Failed to build the summary' });
    return;
  }

  res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60');
  if (req.query?.format === 'text') {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.status(200).send(summaryText(summary));
    return;
  }
  res.status(200).json(summary);
}
