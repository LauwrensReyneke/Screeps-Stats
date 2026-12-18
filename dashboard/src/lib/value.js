// What each room gives for what it costs: upgrading (all of it adds to GCL,
// whatever the room's level) against its CPU and its own income, over the
// range. Shared by the dashboard and /api/summary.

const avgOf = (series, key) => {
  const vals = (series || []).map((p) => p[key]).filter((v) => v !== null && v !== undefined && Number.isFinite(Number(v)));
  return vals.length ? vals.reduce((s, v) => s + Number(v), 0) / vals.length : null;
};

// A room at under this share of the colony's GCL per CPU costs more than it gives.
export const VALUE_LOW = 0.5;
const VALUE_HIGH = 1.25;

/**
 * @param {object[]} rooms     live rooms
 * @param {object} roomSeries  per-room history over the range
 * @param {object} ledger      bot energy ledger per room (global.energy.rooms)
 * @returns {{ rows: object[], colony: { perCpu, upgrade, cpu } }}
 */
export function roomValue(rooms, roomSeries = {}, ledger = {}) {
  const rows = (rooms || []).filter((r) => r.owned).map((r) => {
    const s = roomSeries[r.name];
    const upgrade = avgOf(s, 'upgrade_per_tick') ?? (Number(r.upgradePerTick) || 0);
    const cpu = avgOf(s, 'room_cpu') ?? (Number(r.cpuTotal) || 0);
    const l = ledger[r.name];
    const income = l ? (Number(l.harvest) || 0) + (Number(l.remote) || 0) : null;
    return {
      name: r.name, rcl: r.rcl, upgrade, cpu, income,
      perCpu: cpu > 0.05 ? upgrade / cpu : null,
      toController: income ? Math.min(1.5, upgrade / income) : null,
    };
  });
  const up = rows.reduce((s, r) => s + r.upgrade, 0);
  const cpu = rows.reduce((s, r) => s + r.cpu, 0);
  const perCpu = cpu > 0 ? up / cpu : null;
  for (const r of rows) {
    r.ratio = perCpu && r.perCpu !== null ? r.perCpu / perCpu : null;
    r.level = r.ratio === null ? 'neutral' : r.ratio < VALUE_LOW ? 'warning' : r.ratio >= VALUE_HIGH ? 'good' : 'neutral';
    // A room below RCL8 is also buying its next level; say so beside a low figure.
    r.note = r.ratio === null ? 'no CPU measured'
      : r.ratio < VALUE_LOW ? (r.rcl < 8 ? 'low, still levelling' : 'costs more than it gives')
        : r.ratio >= VALUE_HIGH ? 'pays its way' : 'about average';
  }
  rows.sort((a, b) => (b.perCpu ?? -1) - (a.perCpu ?? -1));
  return { rows, colony: { perCpu, upgrade: up, cpu } };
}
