// Where the credits go (bot lib.credits, ECO-45) and what each room's mineral
// is doing. Shared by the dashboard and /api/summary.

// Spending in one hue family (the accent, then greys) and income in green:
// the split that matters is in against out, not one buyer against another.
export const SPEND = [
  { key: 'energyBuy', label: 'Buying energy', short: 'energy', cls: 'bg-indigo-500', setting: 'energyBuyAbove' },
  { key: 'boostBuy', label: 'Buying minerals and boosts', short: 'boosts', cls: 'bg-indigo-300', setting: 'buying' },
  { key: 'powerBuy', label: 'Buying power and ops', short: 'power', cls: 'bg-slate-500', setting: 'buying' },
  { key: 'otherBuy', label: 'Buying anything else', short: 'other', cls: 'bg-slate-400' },
  { key: 'fees', label: 'Fees and other costs', short: 'fees', cls: 'bg-slate-300' },
];
export const INCOME = [
  { key: 'sales', label: 'Sales', short: 'sales', cls: 'bg-emerald-500' },
  { key: 'otherIn', label: 'Other income (pixels and the like)', short: 'other', cls: 'bg-emerald-300' },
];

const DAY_MS = 86_400_000;

/**
 * The bot's credit flow, per tick and per day (with the tick length known).
 * @returns {null | { spend, income, spent, earned, net, perDay(ticks->day), top, sold, missed, samples }}
 */
export function creditReport(flow, tickMs) {
  if (!flow) return null;
  const ticksADay = tickMs ? DAY_MS / tickMs : null;
  const day = (v) => (ticksADay ? v * ticksADay : null);
  const v = { ...flow, fees: Math.max(0, -(flow.other || 0)), otherIn: Math.max(0, flow.other || 0) };
  const side = (defs) => {
    const sum = defs.reduce((s, d) => s + Math.max(0, v[d.key] || 0), 0);
    return {
      sum, sumDay: day(sum),
      items: defs.map((d) => ({ ...d, perTick: Math.max(0, v[d.key] || 0), perDay: day(Math.max(0, v[d.key] || 0)) }))
        .filter((d) => d.perTick > 0)
        .map((d) => ({ ...d, share: sum > 0 ? d.perTick / sum : 0 })),
    };
  };
  const spend = side(SPEND);
  const income = side(INCOME);
  const net = income.sum - spend.sum;
  const top = [...spend.items].sort((a, b) => b.perTick - a.perTick)[0] || null;
  const sold = Object.entries(flow.sold || {}).map(([res, perTick]) => ({ res, perTick, perDay: day(perTick) })).sort((a, b) => b.perTick - a.perTick);
  return { spend, income, net, netDay: day(net), top, sold, missed: !!flow.missed, samples: flow.samples || 0, ticksADay };
}

// A mineral counts as selling when it brings at least this a tick.
const SELLING = 0.05;
// Stock this far over the keep with no sales is held for nothing.
const OVER_KEEP = 1000;

/**
 * Each owned room's mineral: what is left, what the room holds, whether it is
 * mined and sold, and the state that calls for (good / warning / neutral).
 */
export function mineralRows(rooms, flow) {
  const sold = flow?.sold || {};
  return (rooms || []).filter((r) => r.owned && r.mineral).map((r) => {
    const m = r.mineral;
    const miners = r.creepsByRole?.extractor || 0;
    const soldPerTick = sold[m.type] || 0;
    const over = m.keep !== null && m.keep !== undefined ? m.stock - m.keep : null;
    let level = 'good';
    let state = miners ? 'mining' : 'held';
    if (r.rcl < 6) { level = 'neutral'; state = 'extractor at RCL6'; }
    else if (!m.extractor) { level = 'warning'; state = 'no extractor'; }
    else if (m.amount <= 0) { level = 'neutral'; state = 'depleted'; }
    // The bot mines only what the chain or the market wants: idle on a
    // mineral held in plenty is by design.
    else if (!miners && m.wanted === false) { level = 'neutral'; state = 'enough held'; }
    else if (!miners) { level = 'warning'; state = 'not mined'; }
    if (over !== null && over > OVER_KEEP && soldPerTick < SELLING && level === 'good') { level = 'warning'; state = 'stock not selling'; }
    return {
      name: r.name, rcl: r.rcl, type: m.type, amount: m.amount, regen: m.regen, stock: m.stock, keep: m.keep,
      over, extractor: m.extractor, miners, soldPerTick, level, state,
    };
  }).sort((a, b) => ({ warning: 0, neutral: 1, good: 2 }[a.level] - { warning: 0, neutral: 1, good: 2 }[b.level]) || a.name.localeCompare(b.name));
}
