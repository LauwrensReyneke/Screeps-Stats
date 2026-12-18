// Browser notifications for alerts that turn to Act, so the dashboard can sit
// in a background tab. Each alert is announced once while it lasts; the ones
// already announced are kept in localStorage, so a reload does not repeat
// them. Phones: the local API server can push the same alerts (NOTIFY_URL).

const KEY = 'screeps-stats.notified.v1';
// An alert gone this long and back is news again.
const FORGET_MS = 6 * 3_600_000;

export const notifySupported = () => typeof window !== 'undefined' && 'Notification' in window;
export const notifyPermission = () => (notifySupported() ? Notification.permission : 'unsupported');

export async function askPermission() {
  if (!notifySupported()) return 'unsupported';
  if (Notification.permission === 'granted' || Notification.permission === 'denied') return Notification.permission;
  try { return await Notification.requestPermission(); } catch { return 'denied'; }
}

const alertKey = (a) => `${a.room || ''}|${a.title}`;

function load() {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; }
}
function save(m) {
  try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* private mode */ }
}

/**
 * The Act alerts not announced yet; marks them announced and forgets the
 * ones that have stayed gone a while.
 * @param {object[]} alerts the dashboard's alerts
 * @returns {object[]} the new ones
 */
export function newCritical(alerts, now = Date.now()) {
  const seen = load();
  const live = new Set();
  const fresh = [];
  for (const a of alerts || []) {
    if (a.level !== 'critical') continue;
    const k = alertKey(a);
    live.add(k);
    if (!seen[k]) fresh.push(a);
    seen[k] = now;
  }
  for (const k of Object.keys(seen)) if (!live.has(k) && now - seen[k] > FORGET_MS) delete seen[k];
  save(seen);
  return fresh;
}

/** Show one alert; a click brings the dashboard forward and runs onOpen. */
export function show(a, onOpen) {
  if (notifyPermission() !== 'granted') return;
  try {
    const n = new Notification(`Screeps: ${a.title}`, { body: a.detail || '', tag: alertKey(a), renotify: false });
    n.onclick = () => { window.focus(); onOpen?.(a); n.close(); };
  } catch { /* some browsers only notify from a service worker */ }
}
