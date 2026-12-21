// Series over the range from the stored history (GET /api/history rows), for
// the trend charts: credits by cause, energy flows, remote mining, the
// colony's size, and creep CPU by branch. Pure, so the arithmetic is tested.
//
// A row's `metrics` are frame averages (bot lib.ledger, lib.credits,
// lib.remote); `profile` is creep CPU by branch (bot lib.profile), stored as
// `role:label|logic` (logic a run) and `role:label|tick` (CPU a tick).

const DAY_MS = 86_400_000;

/** [[ts, v]] for one metric, scaled; points without it are left out. */
export function metricSeries(history, key, scale = 1) {
  const out = [];
  for (const r of history || []) {
    const v = Number(r.metrics?.[key]);
    if (r.metrics && r.metrics[key] !== undefined && Number.isFinite(v)) out.push([Number(r.ts), v * scale]);
  }
  return out;
}

/** [[ts, v]] for a top-level row column. */
export function columnSeries(history, key, scale = 1) {
  return (history || [])
    .filter((r) => r[key] !== null && r[key] !== undefined && Number.isFinite(Number(r[key])))
    .map((r) => [Number(r.ts), Number(r[key]) * scale]);
}

/** Ticks a day at the measured tick length, or null. */
export const ticksADay = (tickMs) => (tickMs ? DAY_MS / tickMs : null);

// Spending by cause (credits a tick, as the bot's lib.credits measures).
// Fees and other: credit_other below zero is a cost, above zero income.
export const CREDIT_SPEND = [
  { key: 'credit_energyBuy', name: 'Buying energy' },
  { key: 'credit_boostBuy', name: 'Minerals and boosts' },
  { key: 'credit_powerBuy', name: 'Power and ops' },
  { key: 'credit_otherBuy', name: 'Anything else' },
];

/**
 * Credits by cause, a day where the tick length is known (else a tick):
 * spending stacked by cause, and sales and the net as lines.
 */
export function creditTrends(history, tickMs) {
  const k = ticksADay(tickMs) || 1;
  const spend = CREDIT_SPEND.map((c) => ({ name: c.name, data: metricSeries(history, c.key, k) }));
  const fees = metricSeries(history, 'credit_other', k).map(([t, v]) => [t, Math.max(0, -v)]);
  spend.push({ name: 'Fees and other', data: fees });
  return {
    unit: ticksADay(tickMs) ? '/day' : '/t',
    spend,
    flow: [
      { name: 'Sales', data: metricSeries(history, 'credit_sales', k) },
      { name: 'Net', data: metricSeries(history, 'credit_net', k) },
    ],
  };
}

/** Where the energy came from and went, a tick: income stacked, uses stacked. */
export function energyTrends(history) {
  const s = (key, name) => ({ name, data: metricSeries(history, key) });
  return {
    income: [s('energy_harvest', 'Harvest'), s('energy_remote', 'Remote'), s('energy_bought', 'Bought')],
    uses: [
      s('energy_upgrade', 'Upgrading'), s('energy_spawn', 'Spawning'), s('energy_repair', 'Repairs'),
      s('energy_freight', 'Freight'), s('energy_linkLoss', 'Link losses'),
    ],
    banked: [s('energy_banked', 'Banked')],
  };
}

/** Remote mining: operations running, energy and CPU a tick, and energy per CPU. */
export function remoteTrends(history) {
  const energy = metricSeries(history, 'remoteEnergy');
  const cpu = new Map(metricSeries(history, 'remoteCpu'));
  const perCpu = energy.filter(([t]) => (cpu.get(t) || 0) > 0.05).map(([t, e]) => [t, e / cpu.get(t)]);
  return {
    ops: [{ name: 'Operations', data: metricSeries(history, 'remoteOps') }],
    flow: [{ name: 'Energy a tick', data: energy }, { name: 'CPU a tick', data: [...cpu.entries()] }],
    perCpu: [{ name: 'Energy per CPU', data: perCpu }],
  };
}

/** The colony's size and cost: Memory, creeps and CPU a creep. */
export function systemTrends(history) {
  return {
    memory: [{ name: 'Memory', data: columnSeries(history, 'memory_bytes', 1 / 1024) }],
    creeps: [{ name: 'Creeps', data: columnSeries(history, 'total_creeps') }],
    perCreep: [{ name: 'CPU a creep', data: columnSeries(history, 'cpu_per_creep') }],
  };
}

/**
 * The branches that cost most now (bot profile top, by CPU a tick), up to n.
 * @returns {string[]} keys like 'upgrader:none'
 */
export function topBranches(top, n = 6) {
  return [...(top || [])].sort((a, b) => (b.perTick || 0) - (a.perTick || 0)).slice(0, n).map((t) => t.key);
}

/** Logic a run over the range, for each branch key. */
export function branchTrends(history, keys) {
  return keys.map((key) => ({
    name: key,
    data: (history || [])
      .filter((r) => r.profile && Number.isFinite(Number(r.profile[`${key}|logic`])))
      .map((r) => [Number(r.ts), Number(r.profile[`${key}|logic`])]),
  }));
}

/**
 * A row in "Did it help?": the branches whose logic a run moved most between
 * two windows (bot CPU-32 deploys).
 * @returns {{ key, before, after, change }[]} biggest relative move first
 */
export function branchMoves(before, after, n = 3) {
  const out = [];
  for (const [key, b] of Object.entries(before || {})) {
    const a = after?.[key];
    if (!(b > 0) || !Number.isFinite(a)) continue;
    out.push({ key, before: b, after: a, change: (a - b) / b });
  }
  return out.sort((x, y) => Math.abs(y.change) - Math.abs(x.change)).slice(0, n);
}

/**
 * The previous period's series shifted onto this one's time axis, for a faint
 * comparison line on a chart.
 */
export function shiftSeries(data, by) {
  return (data || []).map(([t, v]) => [t + by, v]);
}
