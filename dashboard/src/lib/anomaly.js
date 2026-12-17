// Numbers far outside their own usual range: the last few points against the
// rest of the range, measured robustly (median and median absolute deviation,
// so one old spike does not hide a new one). Each check also needs the move
// to be big in absolute terms, or a flat series flags every wobble.

const RECENT = 3;
const MIN_POINTS = 12;
const Z = 3.5;

/**
 * @param {number[]} values  oldest first
 * @param {number} minMove   the smallest move worth a flag, in the series' unit
 * @returns {{ now: number, usual: number, z: number, direction: 'up'|'down' }|null}
 */
export function unusual(values, minMove) {
  const v = values.filter((x) => Number.isFinite(x));
  if (v.length < MIN_POINTS) return null;
  const base = v.slice(0, -RECENT).sort((a, b) => a - b);
  const med = base[Math.floor(base.length / 2)];
  const mad = [...base.map((x) => Math.abs(x - med))].sort((a, b) => a - b)[Math.floor(base.length / 2)];
  const recent = v.slice(-RECENT).reduce((s, x) => s + x, 0) / RECENT;
  const move = recent - med;
  if (Math.abs(move) < minMove) return null;
  const scale = 1.4826 * mad || (Math.max(...base) - Math.min(...base)) / 4 || Math.abs(med) * 0.05 || 1;
  const z = move / scale;
  if (Math.abs(z) < Z) return null;
  return { now: recent, usual: med, z, direction: move > 0 ? 'up' : 'down' };
}

const r1 = (v) => (Math.abs(v) >= 100 ? Math.round(v).toLocaleString('en') : (+v.toFixed(1)).toString());

/**
 * Every unusual movement over the range, biggest first.
 * @returns {{ key, area, label, room?, text, direction, bad: boolean, z }[]}
 */
export function findUnusual({ history = [], roomSeries = {}, rooms = [] }) {
  const out = [];
  // up: is a rise bad (true), good (false), or neither (null)?
  const check = (key, area, label, values, minMove, upIsBad, extra = {}) => {
    const u = unusual(values, minMove);
    if (!u) return;
    out.push({
      key, area, label, ...extra, direction: u.direction, z: u.z,
      bad: upIsBad === null ? false : u.direction === 'up' ? upIsBad : !upIsBad,
      text: `${label} ${u.direction === 'up' ? 'up' : 'down'} to ${r1(u.now)} from a usual ${r1(u.usual)}`,
    });
  };

  check('cpu', 'systems', 'CPU', history.map((r) => Number(r.cpu_used)), 1.5, true);
  const roles = new Set(history.flatMap((r) => Object.keys(r.roles_cpu || {})));
  for (const role of roles) {
    check(`cpu-${role}`, 'systems', `${role} CPU`, history.map((r) => Number(r.roles_cpu?.[role]?.cpu)), 0.75, true, { role });
  }
  const m = (k) => history.map((r) => Number(r.metrics?.[k]));
  check('energyIn', 'economy', 'Energy income', m('energy_in'), 15, false);
  check('upgrade', 'growth', 'Energy upgrading', m('energy_upgrade'), 10, false);
  check('banked', 'economy', 'Energy banked a tick', m('energy_banked'), 15, false);
  const lost = history.map((r) => {
    const x = r.metrics || {};
    if (x.energy_other === undefined) return NaN;
    return (x.waste_unharvested || 0) + Math.max(0, (x.energy_other || 0) - (x.waste_decay || 0)) + (x.energy_linkLoss || 0) + (x.waste_decay || 0) + (x.waste_early || 0);
  });
  check('waste', 'waste', 'Energy lost', lost, 6, true);

  for (const room of rooms.filter((r) => r.owned)) {
    const s = roomSeries[room.name] || [];
    check(`up-${room.name}`, 'rooms', `${room.name} upgrading`, s.map((p) => Number(p.upgrade_per_tick)), 3, false, { room: room.name });
    check(`cpu-${room.name}`, 'rooms', `${room.name} CPU`, s.map((p) => Number(p.room_cpu)), 0.75, true, { room: room.name });
    const bank = s.map((p) => (p.storage_energy || 0) + (p.terminal_energy || 0));
    const step = bank.slice(1).map((v, i) => v - bank[i]);
    check(`bank-${room.name}`, 'rooms', `${room.name} bank change`, step, 800, false, { room: room.name });
  }
  return out.sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
}
