// What the page shows, in the URL hash, so any state can be linked, survives
// a reload and walks back with the browser's Back:
//
//   #rooms/W57S27?sort=stored.desc&section=sec-table
//    view  room     the rooms table's sort  a section to scroll to
//
// The view is required (an unknown one falls back); the rest is optional.
// Old links keep working: #waste (a view until 2026-12-19) opens Economy at
// its energy-lost section.

const LEGACY = { waste: { view: 'economy', section: 'sec-waste-energy' } };
const ROOM = /^[WE]\d+[NS]\d+$/;

/** @returns {{ view: string, room: string|null, section: string|null, sort: {key: string, dir: 'asc'|'desc'}|null }} */
export function parseHash(hash, viewKeys, fallback = 'overview') {
  const raw = String(hash || '').replace(/^#/, '');
  const [path, query = ''] = raw.split('?');
  const [first = '', second = ''] = path.split('/');
  const params = new URLSearchParams(query);
  const legacy = LEGACY[first];
  const view = legacy ? legacy.view : viewKeys.includes(first) ? first : fallback;
  const room = ROOM.test(decodeURIComponent(second)) ? decodeURIComponent(second) : null;
  const [key, dir] = (params.get('sort') || '').split('.');
  return {
    view,
    room,
    section: params.get('section') || legacy?.section || null,
    sort: key ? { key, dir: dir === 'asc' ? 'asc' : 'desc' } : null,
  };
}

export function formatHash({ view, room = null, section = null, sort = null }) {
  const params = new URLSearchParams();
  if (sort?.key) params.set('sort', `${sort.key}.${sort.dir === 'asc' ? 'asc' : 'desc'}`);
  if (section) params.set('section', section);
  const q = params.toString();
  return `#${view}${room ? `/${encodeURIComponent(room)}` : ''}${q ? `?${q}` : ''}`;
}
