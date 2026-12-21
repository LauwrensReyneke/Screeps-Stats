// api/history.js — Vercel Serverless Function
// Returns historical snapshots from SQLite.
// Locally: reads from data/screeps-history.db
// Vercel:  reads from Vercel Blob Storage (BLOB_READ_WRITE_TOKEN required)
//
// Range mode (used by the dashboard):
//   since   (number)  — unix ms; 0 = all history
//   points  (number)  — target point count; rows are folded into time buckets
//   scope   ('rooms') — every room's series in one response
//   until   (number)  — unix ms; the range's end (default now), for a previous period
//
//   GET /api/history?since=1700000000000&points=240
//   GET /api/history?since=1700000000000&points=120&scope=rooms
//
// Compare mode: this week's headline figures against last week's.
//   GET /api/history?scope=compare[&days=7]
//
// Impact mode: every change in the last `days`, the `hours` before it
// against the hours after.
//   GET /api/history?scope=impact[&days=7&hours=6]
//
// Legacy mode (raw rows):
//   room    (string)  — filter to a specific room name
//   limit   (number)  — max rows, default 288
//   since   (number)  — unix ms, only rows with ts >= since

import { queryHistory, queryRange, queryRoomsRange, queryCompare, queryImpacts } from './_db.js';

const MAX_POINTS = 1000;

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const { room, limit: limitStr, since: sinceStr, points: pointsStr, scope } = req.query || {};

  if (scope === 'impact') {
    const days = Math.max(1, Math.min(Number(req.query.days) || 7, 30));
    const hours = Math.max(1, Math.min(Number(req.query.hours) || 6, 48));
    try {
      res.setHeader('Cache-Control', 's-maxage=120, stale-while-revalidate=300');
      res.status(200).json(await queryImpacts({ days, hours }));
    } catch (err) {
      console.error('[api/history] impact query error:', err.message);
      res.status(502).json({ error: 'Failed to measure changes' });
    }
    return;
  }

  if (scope === 'compare') {
    const days = Math.max(1, Math.min(Number(req.query.days) || 7, 30));
    try {
      const result = await queryCompare({ span: days * 86_400_000 });
      res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
      res.status(200).json(result);
    } catch (err) {
      console.error('[api/history] compare query error:', err.message);
      res.status(502).json({ error: 'Failed to compare' });
    }
    return;
  }

  // Range mode (dashboard v2): ?since=<ms>&points=<n>[&scope=rooms]
  // Server-side downsampling to roughly `points` buckets across the range;
  // scope=rooms returns every room's series in one response.
  if (pointsStr !== undefined) {
    const points = Math.max(10, Math.min(Number(pointsStr) || 240, MAX_POINTS));
    const sinceMs = Number(sinceStr) || 0;
    // until: the range's end (a previous period, for comparison); now by default.
    const untilMs = Number(req.query.until) || Date.now();
    try {
      const result = scope === 'rooms'
        ? await queryRoomsRange({ since: sinceMs, until: untilMs, points })
        : await queryRange({ since: sinceMs, until: untilMs, points });
      res.setHeader('Cache-Control', 's-maxage=10, stale-while-revalidate=30');
      res.status(200).json(result);
    } catch (err) {
      console.error('[api/history] range query error:', err.message);
      res.status(502).json({ error: 'Failed to query history' });
    }
    return;
  }

  // Legacy mode: newest `limit` raw rows, optionally for one room.
  const limit = Math.min(Number(limitStr) || 288, 1440);
  const since = sinceStr ? Number(sinceStr) : undefined;

  let rows;
  try {
    rows = await queryHistory({ room: room || undefined, limit, since });
  } catch (err) {
    console.error('[api/history] query error:', err.message);
    res.status(502).json({ error: 'Failed to query history' });
    return;
  }

  // Return in ascending chronological order so charts render left → right
  rows.reverse();

  res.setHeader('Cache-Control', 's-maxage=10, stale-while-revalidate=30');
  res.status(200).json({ rows, count: rows.length });
}
