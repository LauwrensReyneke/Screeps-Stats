// The colony's data: the live snapshot, its history, and the supporting
// requests, fetched and kept fresh.
//
// Polling: once a minute (the API reads the stats segment at most that
// often). Paused while the tab is hidden; back in view, a refresh if the
// last one is a poll old. A failed snapshot doubles the wait, up to five
// minutes, and resets on success. One refresh at a time: a second request
// while one runs joins it.
//
// Freshness is the snapshot's age (data.ts: when the API read the segment),
// not when the browser last asked: a cached or persisted snapshot served
// after an upstream error is old however recently it arrived, and the API
// says so in a Warning header.

import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { msPerTick } from '../lib/derive.js';

export const RANGES = [
  { key: '1h', label: '1h', ms: 3_600_000 },
  { key: '6h', label: '6h', ms: 6 * 3_600_000 },
  { key: '24h', label: '24h', ms: 24 * 3_600_000 },
  { key: '7d', label: '7d', ms: 7 * 24 * 3_600_000 },
  { key: '30d', label: '30d', ms: 30 * 24 * 3_600_000 },
  { key: 'all', label: 'All', ms: null },
];
const GLOBAL_POINTS = 240;
const ROOM_POINTS = 120;
export const POLL_MS = 60_000;
const MAX_BACKOFF_MS = 5 * 60_000;
// A snapshot older than three polls is stale whatever the request said.
const STALE_AFTER_MS = 3 * POLL_MS;

async function getJson(url) {
  const res = await fetch(url);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
  return { body, warning: res.headers.get('Warning') };
}

export function useColonyData({ range, shard }) {
  const data = ref(null);
  const statsError = ref('');
  const historyError = ref('');
  // The API's own note when it served a cached snapshot ("Upstream 429...").
  const servedNote = ref('');
  const fetchedAt = ref(null);
  const now = ref(Date.now());
  const refreshing = ref(false);
  const failures = ref(0);

  const history = ref([]);
  const loadedRange = ref(null);
  const bucketMs = ref(0);
  const roomSeries = ref({});
  // Deploys in the range (bot CPU-32), and the period before the range, for a
  // faint comparison line on the Overview's chart.
  const deploys = ref([]);
  const prevHistory = ref([]);
  const prevFor = ref(null);
  const actionLog = ref([]);
  const compareData = ref(null);
  const impactData = ref(null);

  // ── requests ──────────────────────────────────────────────────────────────
  async function fetchStats(force = false) {
    try {
      // force: past the API's one-minute cache (after a game action, to see it land).
      const { body, warning } = await getJson(force ? '/api/stats?force=1' : '/api/stats');
      data.value = body;
      fetchedAt.value = Date.now();
      statsError.value = '';
      servedNote.value = warning ? warning.replace(/^199 - /, '') : '';
      failures.value = 0;
    } catch (err) {
      statsError.value = err.message || 'Unknown error';
      failures.value += 1;
    }
  }

  let historyRequest = 0;
  async function fetchHistory() {
    const id = ++historyRequest;
    const opt = RANGES.find((r) => r.key === range.value);
    const since = opt?.ms ? Date.now() - opt.ms : 0;
    const forRange = range.value;
    try {
      const [g, r] = await Promise.all([
        getJson(`/api/history?since=${since}&points=${GLOBAL_POINTS}`),
        getJson(`/api/history?since=${since}&points=${ROOM_POINTS}&scope=rooms`),
      ]);
      if (id !== historyRequest) return; // a newer range was selected meanwhile
      history.value = g.body.rows || [];
      deploys.value = g.body.deploys || [];
      bucketMs.value = g.body.bucketMs || 0;
      roomSeries.value = r.body.rooms || {};
      loadedRange.value = forRange;
      historyError.value = '';
    } catch (err) {
      if (id !== historyRequest) return;
      // The live snapshot still renders; the charts say history failed
      // rather than "not enough history".
      historyError.value = err.message || 'Unknown error';
      if (!loadedRange.value) loadedRange.value = forRange;
    }
  }

  // The period before the range, as long as it (none for All). It changes
  // only as the range slides, so once per range and every ten minutes.
  let prevAt = 0;
  async function fetchPrevious() {
    const opt = RANGES.find((r) => r.key === range.value);
    if (!opt?.ms) { prevHistory.value = []; prevFor.value = null; return; }
    if (prevFor.value === range.value && Date.now() - prevAt < 600_000) return;
    const forRange = range.value;
    const until = Date.now() - opt.ms;
    try {
      const { body } = await getJson(`/api/history?since=${until - opt.ms}&until=${until}&points=${GLOBAL_POINTS}`);
      if (range.value !== forRange) return;
      prevHistory.value = body.rows || [];
      prevFor.value = forRange;
      prevAt = Date.now();
    } catch { /* the comparison line is extra */ }
  }

  // Commands sent from the dashboard (api/action), for the chart markers.
  async function fetchActions() {
    try { actionLog.value = (await getJson('/api/action?log=1&limit=50')).body.log || []; } catch { /* markers are extra */ }
  }

  // This week against the last: slow to move, so every ten minutes.
  let compareAt = 0;
  async function fetchCompare() {
    if (Date.now() - compareAt < 600_000) return;
    try { compareData.value = (await getJson('/api/history?scope=compare&days=7')).body; compareAt = Date.now(); } catch { /* extra */ }
  }

  // Every change in the last week against what followed.
  let impactAt = 0;
  async function fetchImpacts(force = false) {
    if (!force && Date.now() - impactAt < 300_000) return;
    try { impactData.value = (await getJson('/api/history?scope=impact&days=7&hours=6')).body; impactAt = Date.now(); } catch { /* extra */ }
  }

  let inFlight = null;
  /** Everything, once at a time; force goes past the API's cache. */
  function refresh({ force = false } = {}) {
    if (inFlight) return inFlight;
    refreshing.value = true;
    inFlight = (async () => {
      await fetchStats(force);
      await Promise.all([fetchHistory(), fetchActions(), fetchCompare(), fetchImpacts(force), fetchPrevious()]);
    })().finally(() => {
      refreshing.value = false;
      inFlight = null;
      schedule();
    });
    return inFlight;
  }

  // ── polling ───────────────────────────────────────────────────────────────
  let pollTimer = null;
  let clockTimer = null;
  const nextDelay = () => Math.min(MAX_BACKOFF_MS, POLL_MS * 2 ** failures.value);
  function schedule() {
    clearTimeout(pollTimer);
    if (typeof document !== 'undefined' && document.hidden) return; // resumes on visibility
    pollTimer = setTimeout(() => refresh(), nextDelay());
  }
  function onVisibility() {
    if (document.hidden) { clearTimeout(pollTimer); return; }
    now.value = Date.now();
    if (!fetchedAt.value || Date.now() - fetchedAt.value >= POLL_MS) refresh();
    else schedule();
  }

  onMounted(() => {
    refresh();
    clockTimer = setInterval(() => { now.value = Date.now(); }, 5000);
    document.addEventListener('visibilitychange', onVisibility);
  });
  onUnmounted(() => {
    clearTimeout(pollTimer);
    clearInterval(clockTimer);
    document.removeEventListener('visibilitychange', onVisibility);
  });
  watch(range, () => { fetchHistory(); fetchPrevious(); });

  // ── derived ───────────────────────────────────────────────────────────────
  const snapshotAge = computed(() => (Number(data.value?.ts) ? Math.max(0, now.value - Number(data.value.ts)) : null));
  /** loading | ok | stale | error */
  const status = computed(() => {
    if (!data.value) return statsError.value ? 'error' : 'loading';
    if (statsError.value || servedNote.value) return 'stale';
    if (snapshotAge.value !== null && snapshotAge.value > STALE_AFTER_MS) return 'stale';
    return 'ok';
  });
  const staleReason = computed(() => {
    if (status.value !== 'stale') return '';
    if (statsError.value) return statsError.value;
    if (servedNote.value) return servedNote.value;
    return 'the API has not read a new snapshot';
  });

  const shardOptions = computed(() => [...new Set((data.value?.rooms || []).map((r) => r.shard || 'unknown'))].sort());
  watch(shardOptions, (opts) => { if (shard.value !== 'all' && !opts.includes(shard.value)) shard.value = 'all'; });

  const rooms = computed(() => (data.value?.rooms || [])
    .filter((r) => shard.value === 'all' || r.shard === shard.value)
    // An API from before `owned` existed: a room with a controller level is ours.
    .map((r) => (r.owned === undefined ? { ...r, owned: r.rcl > 0 } : r)));
  const ownedRooms = computed(() => rooms.value.filter((r) => r.owned));
  // The snapshot with the shard filter applied: what every panel reads. One
  // object, made once per change (the template spread a new one per render).
  const scoped = computed(() => (data.value ? { ...data.value, rooms: rooms.value } : null));
  const tickMs = computed(() => msPerTick(history.value));
  const rangeLabel = computed(() => (range.value === 'all' ? 'all history' : `the last ${range.value}`));

  return {
    range, shard, data, scoped, rooms, ownedRooms, shardOptions,
    history, loadedRange, bucketMs, roomSeries, actionLog, compareData, impactData, deploys, prevHistory, prevFor,
    status, statsError, historyError, staleReason, snapshotAge, fetchedAt, now, refreshing,
    tickMs, rangeLabel,
    refresh, fetchStats, fetchHistory, fetchImpacts,
  };
}
