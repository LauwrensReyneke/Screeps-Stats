// Did a change help? Each change's hours before against the hours after
// (GET /api/history?scope=impact), read with compare.js's rows. Shared by the
// dashboard and /api/summary.

import { compareRows } from './compare.js';
import { branchMoves } from './trends.js';

// Below this share of a window recorded, its figures are a sample.
const THIN = 0.3;
// The figures that decide the verdict, in order of weight.
const KEY = ['gclPerTick', 'upgradePerTick', 'cpu', 'creditsPerDay', 'bank', 'bucket'];

/**
 * @returns {{ ts, source, label, rows, better, worse, verdict, status, measuring, thin, overlaps: string[], afterHours }[]} newest first
 */
export function impactList(res) {
  const hours = res?.hours || 6;
  const list = (res?.changes || []).map((c) => {
    const cmp = compareRows({ cur: c.after, prev: c.before, span: 0 });
    const rows = (cmp?.rows || []).filter((r) => KEY.includes(r.key)).sort((a, b) => KEY.indexOf(a.key) - KEY.indexOf(b.key));
    const better = rows.filter((r) => r.status === 'good');
    const worse = rows.filter((r) => r.status === 'warning');
    const measuring = c.afterHours < hours - 0.1;
    const thin = Math.min(c.before.coverage || 0, c.after.coverage || 0) < THIN;
    let verdict;
    let status;
    if (!rows.length || (c.before.points || 0) < 3 || (c.after.points || 0) < 3) { verdict = 'not enough history'; status = 'neutral'; }
    else if (better.length && !worse.length) { verdict = 'better'; status = 'good'; }
    else if (worse.length && !better.length) { verdict = 'worse'; status = 'warning'; }
    else if (better.length || worse.length) { verdict = 'mixed'; status = 'neutral'; }
    else { verdict = 'no clear change'; status = 'neutral'; }
    return {
      ts: c.ts, source: c.source, label: c.expression.replace(/^strategy\./, '').replace(/^layout\./, 'layout.'),
      // A deploy (bot CPU-32): the creep branches whose logic a run moved most.
      moves: c.source === 'deploy' ? branchMoves(c.before?.logic, c.after?.logic, 3) : [],
      rows, better: better.map((r) => r.label), worse: worse.map((r) => r.label),
      verdict, status, measuring, thin, afterHours: c.afterHours, hours, overlaps: [],
    };
  });
  // Changes within one window of each other share their before and after.
  for (const a of list) a.overlaps = list.filter((b) => b !== a && Math.abs(b.ts - a.ts) < hours * 3_600_000).map((b) => b.label);
  return list.reverse();
}
