// Rooms on the world grid: owned rooms, their remotes, the next claim and any
// other room the bot can see, placed by name (W59S24: west of W58, south of S23).

/** A room name as grid coordinates: x grows east, y grows south. */
export function roomXY(name) {
  const m = /^([WE])(\d+)([NS])(\d+)$/.exec(name || '');
  if (!m) return null;
  const x = m[1] === 'W' ? -Number(m[2]) - 1 : Number(m[2]);
  const y = m[3] === 'N' ? -Number(m[4]) - 1 : Number(m[4]);
  return { x, y };
}

/**
 * The cells to draw, with the grid's bounds (just around them).
 * kind: owned | remote | target | colony | seen
 */
export function mapCells({ rooms = [], remote = {}, expansion = null } = {}) {
  const cells = new Map();
  const put = (name, cell) => {
    const xy = roomXY(name);
    if (!xy) return;
    const prev = cells.get(name);
    cells.set(name, { ...(prev || {}), name, ...xy, ...cell, kind: prev?.kind === 'owned' ? 'owned' : cell.kind });
  };
  for (const r of rooms) put(r.name, { kind: r.owned ? 'owned' : 'seen', room: r });
  for (const [name, o] of Object.entries(remote || {})) put(name, { kind: 'remote', home: o.home, active: o.active !== false, op: o });
  if (expansion?.target) put(expansion.target, { kind: 'target' });
  for (const c of expansion?.colonies || []) {
    const prev = cells.get(c.room);
    if (prev?.kind === 'owned') cells.set(c.room, { ...prev, colony: true });
    else put(c.room, { kind: 'colony' });
  }
  const list = [...cells.values()];
  if (!list.length) return { cells: [], minX: 0, maxX: 0, minY: 0, maxY: 0 };
  const xs = list.map((c) => c.x);
  const ys = list.map((c) => c.y);
  return { cells: list, minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

/** The name of the room at grid coordinates (the inverse of roomXY). */
export function roomAt(x, y) {
  const we = x < 0 ? `W${-x - 1}` : `E${x}`;
  const ns = y < 0 ? `N${-y - 1}` : `S${y}`;
  return we + ns;
}
