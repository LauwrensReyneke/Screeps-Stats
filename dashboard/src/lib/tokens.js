// Colour tokens that are not the UI's (tailwind.config.js holds those): the
// room map's terrain, structures and creep spots, light and dark. Structure
// colours identify a type, so they stay the same in both themes (they sit on
// a mid-tone terrain); terrain and the change marks step with the theme.

const MAP_LIGHT = {
  plain: '#e2e8f0', swamp: '#cfe0c8', wall: '#475569', road: '#94a3b8', rampart: '#059669',
  remove: '#dc2626', build: '#16a34a', cursor: '#0f172a', kept: '#94a3b8',
  source: '#facc15', sourceRing: '#854d0e', mineral: '#e5e7eb', mineralRing: '#475569',
  controller: '#0f172a', controllerRing: '#facc15',
};
const MAP_DARK = {
  plain: '#1e293b', swamp: '#283a2c', wall: '#0b1120', road: '#64748b', rampart: '#34d399',
  remove: '#f87171', build: '#4ade80', cursor: '#f8fafc', kept: '#64748b',
  source: '#facc15', sourceRing: '#a16207', mineral: '#e5e7eb', mineralRing: '#94a3b8',
  controller: '#020617', controllerRing: '#facc15',
};

/** The room map's terrain and mark colours for a theme. */
export const mapTokens = (dark) => (dark ? MAP_DARK : MAP_LIGHT);

// Creep spots in a plan: queen, fillers, upgraders.
export const PLAN_SPOTS = { queen: '#d946ef', filler: '#22d3ee', upgrader: '#4ade80' };

// Structures by type (game identity, both themes).
export const STRUCTURE_COLORS = {
  spawn: '#f59e0b', extension: '#fde047', tower: '#8b5cf6', storage: '#3b82f6', terminal: '#06b6d4',
  link: '#c084fc', lab: '#ec4899', factory: '#94a3b8', powerSpawn: '#fb7185', nuker: '#84cc16',
  observer: '#2dd4bf', container: '#b45309', extractor: '#78716c', constructedWall: '#334155',
};
