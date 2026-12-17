<template>
  <div class="min-h-screen">
    <AppHeader
      v-model:range="range"
      v-model:shard="shard"
      v-model:view="view"
      :views="VIEWS"
      :badges="tabStatus"
      :ranges="RANGES"
      :shards="shardOptions"
      :status="status"
      :updatedAgo="updatedAgo"
      :tick="data?.tick || 0"
      :refreshing="refreshing"
      @refresh="refreshAll"
    />

    <!-- Keyed by theme: charts take their colours when built, so a theme
         switch rebuilds them. -->
    <main :key="isDark ? 'dark' : 'light'" class="mx-auto flex w-full max-w-[1400px] flex-col gap-5 px-4 py-6 sm:px-6">
      <!-- loading -->
      <template v-if="!data && status === 'loading'">
        <div class="card h-40 animate-pulse"></div>
        <div class="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
          <div v-for="i in 6" :key="i" class="card h-36 animate-pulse"></div>
        </div>
        <div class="grid gap-5 xl:grid-cols-2"><div class="card h-80 animate-pulse"></div><div class="card h-80 animate-pulse"></div></div>
      </template>

      <!-- error with nothing to show -->
      <div v-else-if="!data" class="card px-6 py-16 text-center">
        <font-awesome-icon :icon="faPlugCircleXmark" class="text-4xl text-rose-400" />
        <p class="mt-3 text-lg font-bold text-slate-900">Can't reach the stats API</p>
        <p class="mt-1 text-sm text-slate-500">{{ errorMessage }}</p>
        <button type="button" class="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-snow hover:bg-indigo-700" @click="refreshAll">Try again</button>
      </div>

      <template v-else>
        <div v-if="status === 'stale'" class="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">
          <font-awesome-icon :icon="faClockRotateLeft" /> Showing the last good snapshot — {{ errorMessage }}
        </div>

        <div v-if="view !== 'overview'" class="rise">
          <h2 class="text-xl font-extrabold tracking-tight text-slate-900">{{ currentView.title }}</h2>
          <p class="mt-0.5 text-sm text-slate-500">{{ currentView.blurb }}</p>
        </div>

        <!-- Each detail view leads with its answer: a sentence and its headline
             numbers. Long views get a bar to jump between their sections. -->
        <ViewSummary v-if="summary" :key="`summary-${view}`" class="rise" style="animation-delay: 20ms" v-bind="summary" />
        <SectionNav v-if="sections.length > 1" :key="`nav-${view}`" :sections="sections" />

        <!-- ── Overview: decide in a glance ──────────────────────────────────
             The verdict first, then the vital signs (each one a way into its
             view), then every room and what holds GCL back. -->
        <template v-if="view === 'overview'">
          <AlertsPanel class="rise" :alerts="alerts" @open-room="openRoom" @go="go" />

          <section class="rise grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6" style="animation-delay: 30ms">
            <VitalTile v-for="v in vitals" :key="v.label" v-bind="v" @go="go(v.to)" />
          </section>

          <section class="rise grid items-start gap-5 xl:grid-cols-[2fr_1fr]" style="animation-delay: 60ms">
            <RoomGrid :rooms="rooms" :roomSeries="roomSeries" @open="openRoom" @all="go('rooms')" />
            <LimitingPanel :data="{ ...data, rooms }" @go="go" />
          </section>
        </template>

        <!-- ── Rooms: every room, sortable ───────────────────────────────── -->
        <template v-else-if="view === 'rooms'">
          <Fold id="sec-matrix" title="Room health matrix" :icon="faTableCells" class="rise" style="animation-delay: 30ms">
            <RoomMatrix :rooms="rooms" :roomSeries="roomSeries" :ledger="data.global?.energy?.rooms || {}" @open="openRoom" />
          </Fold>
          <Fold id="sec-timeline" title="Rooms over time" :icon="faChartArea" class="rise" style="animation-delay: 60ms">
            <RoomTimeline :key="`timeline-${loadedRange}`" :rooms="rooms" :roomSeries="roomSeries" @open="openRoom" />
          </Fold>
          <Fold id="sec-table" title="Every room" :icon="faTableCells" class="rise" style="animation-delay: 90ms">
            <RoomsTable :rooms="rooms" :roomSeries="roomSeries" @open="openRoom" />
          </Fold>
        </template>

        <!-- ── Growth: GCL and the boosts that speed it up ───────────────── -->
        <!-- Keyed by range: a range switch remounts the time-series charts. Updated
             in place, ApexCharts kept the old range's axes (a 24h series drawn on
             the 1h x-axis, its y-axis clipped). The key is the range of the data
             on screen, so the remount comes with the new data, not before it.
             Refreshes still update in place. -->
        <template v-else-if="view === 'growth'">
          <Fold id="sec-gcl" title="GCL push" :icon="faArrowUpRightDots" class="rise" style="animation-delay: 30ms">
            <GclPanel :key="`gcl-${loadedRange}`" :history="history" :roomSeries="roomSeries" :rooms="rooms" :boostStatus="data.global?.market?.boostBuyStatus || null" :chem="data.global?.chem || null" :gclExport="data.global?.gclExport || []" />
          </Fold>
          <Fold id="sec-chem" title="Boost chemistry" :icon="faFlask" :summary="foldSummary.chem" class="rise" style="animation-delay: 60ms">
            <ChemPanel :key="`chem-${loadedRange}`" :chem="data.global?.chem || null" :rooms="rooms" :tickMs="tickMs" :tick="data.tick || 0" :history="history" />
          </Fold>
          <Fold id="sec-power" title="Power" :icon="faBolt" :summary="foldSummary.power" folded class="rise" style="animation-delay: 90ms">
            <PowerPanel :power="data.global?.power || null" />
          </Fold>
          <Fold id="sec-colonies" title="Colonisation" :icon="faFlag" :summary="foldSummary.colonies" folded class="rise" style="animation-delay: 120ms">
            <ColonisationPanel :expansion="data.global?.expansion || null" :tick="data.tick || 0" :tickMs="tickMs" />
          </Fold>
        </template>

        <!-- ── Economy: where the energy comes from and goes ─────────────── -->
        <template v-else-if="view === 'economy'">
          <Fold id="sec-energy" title="Where the energy goes" :icon="faBolt" class="rise" style="animation-delay: 30ms">
            <EnergyPanel :energy="data.global?.energy || null" />
          </Fold>
          <Fold id="sec-policy" title="Room policy" :icon="faTableCells" class="rise" style="animation-delay: 60ms">
            <PolicyTimeline :key="`policy-${loadedRange}`" :roomSeries="roomSeries" :ownedRooms="ownedRooms.map((r) => r.name)" />
          </Fold>
          <section :key="`econ-${loadedRange}`" class="rise grid items-start gap-5 xl:grid-cols-2" style="animation-delay: 90ms">
            <Fold id="sec-buffers" title="Buffers" :icon="faBatteryHalf">
              <RoomBuffers :rooms="rooms" @open="openRoom" />
            </Fold>
            <div class="flex flex-col gap-5">
              <Fold id="sec-remote" title="Remote mining" :icon="faRoute" :summary="foldSummary.remote" :folded="!remoteActive">
                <RemotePanel :remote="data.global?.remote || {}" :cpu="data.cpu || null" />
              </Fold>
              <Fold id="sec-colony" title="Colony over time" :icon="faChartArea">
                <ColonyPanel :history="history" :roomSeries="roomSeries" :ownedRooms="ownedRooms.map((r) => r.name)" />
              </Fold>
            </div>
          </section>
        </template>

        <!-- ── Waste: what the colony loses, and to what ──────────────────── -->
        <template v-else-if="view === 'waste'">
          <WasteView :data="{ ...data, rooms }" :history="history" :avgCpu="avgCpu" :tickMs="tickMs" :rangeKey="loadedRange || ''" @open-room="openRoom" />
        </template>

        <!-- ── Controls: the bot's strategy settings ────────────────────── -->
        <template v-else-if="view === 'controls'">
          <ErrorBoundary><ControlsView :data="{ ...data, rooms }" :summary="colonySummary" @refresh="fetchStats(true)" /></ErrorBoundary>
        </template>

        <!-- ── Layout: plans, rebuild stages and costs ───────────────────── -->
        <template v-else-if="view === 'layout'">
          <ErrorBoundary><MigrationTracker class="rise" style="animation-delay: 30ms" :report="migration" @open="(n) => (layoutFocus = { name: n })" /></ErrorBoundary>
          <ErrorBoundary><LayoutView class="rise" style="animation-delay: 60ms" :rooms="rooms" :layout="data.global?.layout || null" :focus="layoutFocus" @refresh="fetchStats(true)" /></ErrorBoundary>
        </template>

        <!-- ── Systems: CPU and memory ───────────────────────────────────── -->
        <template v-else>
          <Fold id="sec-cpu" title="CPU" :icon="faMicrochip" class="rise" style="animation-delay: 30ms">
            <CpuPanel :key="`cpu-${loadedRange}`" :history="history" :data="data" />
          </Fold>
          <Fold id="sec-cpumap" title="Where CPU went, over time" :icon="faFire" class="rise" style="animation-delay: 40ms">
            <CpuHeatmap :key="`cpumap-${loadedRange}`" :history="history" />
          </Fold>
          <Fold id="sec-memory" title="Memory" :icon="faMemory" :summary="foldSummary.memory" folded class="rise" style="animation-delay: 50ms">
            <MemoryPanel :memory="data.global?.memory || null" :overhead="data.cpu?.overhead ?? null" :tick="data.tick || 0" />
          </Fold>
        </template>

        <p class="pb-2 text-center text-xs text-slate-400">
          {{ history.length }} points over {{ rangeLabel }}<span v-if="bucketMs"> · one point per {{ fmtDuration(bucketMs) }}</span>
          <span v-if="data.memoryBytes"> · Memory {{ fmtBytes(data.memoryBytes) }}</span>
          <span class="hidden sm:inline"> · keys: <kbd class="kbd">1</kbd>–<kbd class="kbd">{{ VIEWS.length }}</kbd> views, <kbd class="kbd">R</kbd> refresh</span>
        </p>
      </template>
    </main>

    <RoomDrawer :open="!!drawerRoom" :room="drawerRoom" :series="drawerRoom ? (roomSeries[drawerRoom.name] || []) : []" @close="drawerRoomName = null" />
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  faMicrochip, faFire, faArrowUpRightDots, faLayerGroup, faBolt, faCoins, faPlugCircleXmark, faClockRotateLeft,
  faFlask, faFlag, faTableCells, faBatteryHalf, faRoute, faChartArea, faMemory, faBucket, faUsers, faArrowTrendUp,
} from '@fortawesome/free-solid-svg-icons';
import AppHeader from './components/AppHeader.vue';
import VitalTile from './components/VitalTile.vue';
import RoomGrid from './components/RoomGrid.vue';
import WasteView from './components/WasteView.vue';
import RoomMatrix from './components/RoomMatrix.vue';
import RoomTimeline from './components/RoomTimeline.vue';
import CpuHeatmap from './components/CpuHeatmap.vue';
import MigrationTracker from './components/MigrationTracker.vue';
import ControlsView from './components/ControlsView.vue';
import AlertsPanel from './components/AlertsPanel.vue';
import CpuPanel from './components/CpuPanel.vue';
import ColonyPanel from './components/ColonyPanel.vue';
import RoomsTable from './components/RoomsTable.vue';
import RoomDrawer from './components/RoomDrawer.vue';
import GclPanel from './components/GclPanel.vue';
import RemotePanel from './components/RemotePanel.vue';
import EnergyPanel from './components/EnergyPanel.vue';
import ChemPanel from './components/ChemPanel.vue';
import LimitingPanel from './components/LimitingPanel.vue';
import PolicyTimeline from './components/PolicyTimeline.vue';
import RoomBuffers from './components/RoomBuffers.vue';
import ViewSummary from './components/ViewSummary.vue';
import SectionNav from './components/SectionNav.vue';
import Fold from './components/Fold.vue';
import MemoryPanel from './components/MemoryPanel.vue';
import PowerPanel from './components/PowerPanel.vue';
import ColonisationPanel from './components/ColonisationPanel.vue';
import LayoutView from './components/LayoutView.vue';
import ErrorBoundary from './components/ErrorBoundary.vue';
import { isDark } from './lib/theme.js';
import { fmtInt, fmtCompact, fmtDuration, fmtBytes, fmtSigned } from './lib/format.js';
import { buildAlerts, currentEta, etaTrend, msPerTick, trueCpu, creditBurn, limitingFactors, CREDIT_FLOOR } from './lib/derive.js';
import { roomHealth, worst } from './lib/health.js';
import { wasteReport } from './lib/waste.js';
import { migrationReport } from './lib/migration.js';
import { buildSummary } from './lib/summary.js';
import { suggestions } from './lib/strategy.js';
import {
  cpuStatus, bucketStatus, creditsStatus, energyStatus as energyStatusOf, wasteStatus as wasteStatusOf, isShort, underCapRooms,
} from './lib/status.js';
import { usePref } from './lib/prefs.js';

const RANGES = [
  { key: '1h', label: '1h', ms: 3_600_000 },
  { key: '6h', label: '6h', ms: 6 * 3_600_000 },
  { key: '24h', label: '24h', ms: 24 * 3_600_000 },
  { key: '7d', label: '7d', ms: 7 * 24 * 3_600_000 },
  { key: '30d', label: '30d', ms: 30 * 24 * 3_600_000 },
  { key: 'all', label: 'All', ms: null },
];
const GLOBAL_POINTS = 240;
const ROOM_POINTS = 120;
// The API reads the stats segment at most once a minute.
const POLL_MS = 60_000;

const range = usePref('range', '24h');

const VIEWS = [
  { key: 'overview', label: 'Overview', title: 'How the colony is doing',
    blurb: 'Anything that needs you, the vital signs, every room, and what holds GCL back.' },
  { key: 'rooms', label: 'Rooms', title: 'Every room',
    blurb: 'Controller, energy, creeps, upgrade rate, CPU and status, room by room. Sort by any column; select a room for its detail.' },
  { key: 'growth', label: 'Growth', title: 'GCL and boosts',
    blurb: 'Where controller progress comes from, room by room, and the boost chemistry that multiplies it.' },
  { key: 'economy', label: 'Economy', title: 'Energy',
    blurb: 'Where the energy comes from and goes, which rooms run short, remote mining and the colony over time.' },
  { key: 'waste', label: 'Waste', title: 'Waste',
    blurb: 'What the colony loses in energy and CPU, to what and where, and whether it is shrinking.' },
  { key: 'systems', label: 'Systems', title: 'CPU and memory',
    blurb: 'CPU against its limit and target, where it goes, and what Memory costs.' },
  { key: 'controls', label: 'Controls', title: 'Strategy controls',
    blurb: 'The bot\'s settings: what the colony\'s state calls for, presets, and every lever with its default. Nothing changes until you apply it.' },
  { key: 'layout', label: 'Layout', title: 'Room layouts',
    blurb: 'Each room\'s modular plan, what moving onto it costs, and where its rebuild stands. Pick a room to see the map.' },
];
// The view is in the URL (#growth), so a view can be linked and survives a
// reload; the remembered one is the fallback.
const viewPref = usePref('view', 'overview');
const fromHash = () => (VIEWS.some((v) => v.key === location.hash.slice(1)) ? location.hash.slice(1) : null);
const view = ref(fromHash() || viewPref.value);
watch(view, (v) => {
  viewPref.value = v;
  if (location.hash.slice(1) !== v) window.history.replaceState(null, '', `#${v}`);
  window.scrollTo({ top: 0 });
});
window.addEventListener('hashchange', () => { const v = fromHash(); if (v) view.value = v; });
const currentView = computed(() => VIEWS.find((v) => v.key === view.value) || VIEWS[0]);
function go(v) { if (VIEWS.some((x) => x.key === v)) view.value = v; }

// Keys: 1-6 switch views, R refreshes. Not while typing, nor with a modifier
// (browser shortcuts), nor under the room drawer.
function onKey(e) {
  if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
  const t = e.target;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  if (drawerRoomName.value) return;
  const n = Number(e.key);
  if (n >= 1 && n <= VIEWS.length) { view.value = VIEWS[n - 1].key; e.preventDefault(); }
  else if (e.key === 'r' || e.key === 'R') { refreshAll(); e.preventDefault(); }
}
const shard = usePref('shard', 'all');

const data = ref(null);
const status = ref('loading');
const errorMessage = ref('');
const lastUpdated = ref(null);
const now = ref(Date.now());
const refreshing = ref(false);

const history = ref([]);
// The range the history on screen belongs to (set when it arrives).
const loadedRange = ref(null);
const bucketMs = ref(0);
const roomSeries = ref({});
const drawerRoomName = ref(null);

// ── fetching ───────────────────────────────────────────────────────────────
function sinceMs() {
  const opt = RANGES.find((r) => r.key === range.value);
  return opt?.ms ? Date.now() - opt.ms : 0;
}

async function getJson(url) {
  const res = await fetch(url);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
  return body;
}

async function fetchStats(force = false) {
  try {
    // force: past the API's one-minute cache (after a game action, to see it land).
    data.value = await getJson(force === true ? '/api/stats?force=1' : '/api/stats');
    lastUpdated.value = Date.now();
    status.value = 'ok';
    errorMessage.value = '';
  } catch (err) {
    errorMessage.value = err.message || 'Unknown error';
    status.value = data.value ? 'stale' : 'error';
  }
}

let historyRequest = 0;
async function fetchHistory() {
  const id = ++historyRequest;
  const since = sinceMs();
  const forRange = range.value;
  try {
    const [g, r] = await Promise.all([
      getJson(`/api/history?since=${since}&points=${GLOBAL_POINTS}`),
      getJson(`/api/history?since=${since}&points=${ROOM_POINTS}&scope=rooms`),
    ]);
    if (id !== historyRequest) return;   // a newer range was selected meanwhile
    history.value = g.rows || [];
    bucketMs.value = g.bucketMs || 0;
    roomSeries.value = r.rooms || {};
    loadedRange.value = forRange;
  } catch {
    // History is supplementary; the live snapshot still renders.
  }
}

async function refreshAll() {
  refreshing.value = true;
  await fetchStats();
  await fetchHistory();
  refreshing.value = false;
}

let pollTimer = null;
let clockTimer = null;
onMounted(() => {
  refreshAll();
  pollTimer = setInterval(refreshAll, POLL_MS);
  clockTimer = setInterval(() => { now.value = Date.now(); }, 5000);
  window.addEventListener('keydown', onKey);
  // The header's height, for what sticks under it (the section bar) and
  // where a jumped-to section lands. It wraps on a narrow screen.
  const header = document.querySelector('header');
  if (header && window.ResizeObserver) {
    headerObserver = new ResizeObserver(() => document.documentElement.style.setProperty('--header-h', `${header.offsetHeight}px`));
    headerObserver.observe(header);
  }
});
let headerObserver = null;
onUnmounted(() => { headerObserver?.disconnect(); clearInterval(pollTimer); clearInterval(clockTimer); window.removeEventListener('keydown', onKey); });
watch(range, fetchHistory);

// ── derived ────────────────────────────────────────────────────────────────
const shardOptions = computed(() => [...new Set((data.value?.rooms || []).map((r) => r.shard || 'unknown'))].sort());
watch(shardOptions, (opts) => { if (shard.value !== 'all' && !opts.includes(shard.value)) shard.value = 'all'; });

// Milliseconds per game tick over the loaded range, for tick-to-time ETAs.
const tickMs = computed(() => msPerTick(history.value));

const rooms = computed(() => (data.value?.rooms || [])
  .filter((r) => shard.value === 'all' || r.shard === shard.value)
  // An API from before `owned` existed: a room with a controller level is ours.
  .map((r) => (r.owned === undefined ? { ...r, owned: r.rcl > 0 } : r)));
const ownedRooms = computed(() => rooms.value.filter((r) => r.owned));

const updatedAgo = computed(() => {
  if (!lastUpdated.value) return null;
  const s = Math.max(0, Math.round((now.value - lastUpdated.value) / 1000));
  return s < 60 ? `${s}s ago` : `${Math.round(s / 60)}m ago`;
});

const rangeLabel = computed(() => (range.value === 'all' ? 'all history' : `the last ${range.value}`));

const cpuLimit = computed(() => Number(data.value?.cpu?.limit) || 20);
const cpuMeasure = computed(() => trueCpu(history.value));
const avgCpu = computed(() => (cpuMeasure.value ? cpuMeasure.value.value : Number(data.value?.cpu?.used) || 0));
// Target: where remote creeps stop spawning (18 since 2026-12-14).
const cpuTarget = computed(() => Number(data.value?.cpu?.gates?.remoteSpawn) || cpuLimit.value * 0.9);

const pixelsSub = computed(() => {
  const px = data.value?.global?.pixels;
  const first = history.value.find((r) => r.pixels !== null && r.pixels !== undefined);
  const last = history.value.at(-1);
  if (px === undefined) return 'pixel count not reported';
  const gained = first && last && last.pixels !== null ? last.pixels - first.pixels : null;
  return gained > 0 ? `${fmtInt(px)} pixels · +${gained} in range` : `${fmtInt(px)} pixels`;
});

const gclEta = computed(() => currentEta(history.value.filter((r) => r.gcl_progress_total > 0),
  { progress: 'gcl_progress', total: 'gcl_progress_total', level: 'gcl_level' }));

// ── Detail views: each one's headline ratios, as tiles ────────────────────
const shareStatus = (share, good, warn) => (share >= good ? 'good' : share >= warn ? 'warning' : 'critical');
// Growth has its own number strip (the GCL panel); Economy and Systems get these.

const gauges = computed(() => {
  const d = data.value;
  if (!d) return [];
  const owned = ownedRooms.value;
  if (view.value === 'economy') {
    const e = d.global?.energy?.total;
    const short = owned.filter((r) => r.policy === 'deficit' || r.policy === 'bootstrap').length;
    const out = [];
    if (e && e.in > 0) {
      out.push({
        label: 'Energy to controllers', value: e.upgrade, max: e.in, display: `${Math.round((e.upgrade / e.in) * 100)}%`,
        caption: `${Math.round(e.upgrade)} of ${Math.round(e.in)} a tick`, status: shareStatus(e.upgrade / e.in, 0.6, 0.45),
      });
    }
    out.push({
      label: 'Rooms with a buffer', value: owned.length - short, max: Math.max(1, owned.length),
      display: `${owned.length - short} / ${owned.length}`, caption: `${short} in deficit or bootstrap`,
      status: short >= 5 ? 'critical' : short >= 2 ? 'warning' : 'good',
    });
    if (e && e.in > 0) {
      const share = e.spawn / e.in;
      out.push({
        label: 'Spent on spawning', value: e.spawn, max: e.in, display: `${Math.round(share * 100)}%`,
        caption: `${Math.round(e.spawn)} a tick · lower is better`, status: share <= 0.25 ? 'good' : share <= 0.35 ? 'warning' : 'critical',
      });
    }
    return out;
  }
  if (view.value === 'systems') {
    const bucket = Number(d.cpu?.bucket) || 0;
    const perCreep = Number(d.cpuPerCreep) || 0;
    return [
      {
        label: 'CPU', value: avgCpu.value, max: cpuLimit.value, display: avgCpu.value.toFixed(1),
        caption: `target ${cpuTarget.value} · limit ${cpuLimit.value}`, status: cpuMeter.value.status,
      },
      {
        label: 'Bucket', value: bucket, max: 10000, display: fmtCompact(bucket),
        caption: `${fmtInt(d.global?.pixels || 0)} pixels`, status: bucketMeter.value.status,
      },
      {
        label: 'CPU per creep', value: perCreep, max: 0.5, display: perCreep.toFixed(3),
        caption: 'one action is 0.2 · lower is better', status: perCreep <= 0.3 ? 'good' : perCreep <= 0.4 ? 'warning' : 'critical',
      },
    ];
  }
  return [];
});

// Gauges as tiles: the ratio's figure, its caption, its state and a bar.
const GAUGE_ICONS = {
  'Energy to controllers': faArrowTrendUp, 'Rooms with a buffer': faBatteryHalf, 'Spent on spawning': faUsers,
  CPU: faMicrochip, Bucket: faBucket, 'CPU per creep': faUsers,
};
const gaugeTiles = computed(() => gauges.value.map((g) => ({
  label: g.label, icon: GAUGE_ICONS[g.label] || faChartArea, value: g.display, sub: g.caption, status: g.status,
  meter: { value: g.value, max: g.max, status: g.status }, gauge: true,
})));

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// Growth's gauges: how far to the next level, how much of the upgrading is
// boosted, and the boost stock against its target.
const growthTiles = computed(() => {
  const d = data.value;
  if (!d) return [];
  const g = d.global?.gcl || {};
  const owned = ownedRooms.value;
  const work = owned.reduce((n, r) => n + (r.upgradeWork || 0), 0);
  const boosted = owned.reduce((n, r) => n + (r.boostedWork || 0), 0);
  const chem = d.global?.chem;
  const stock = chem ? (chem.stock?.GH2O || 0) + (chem.stock?.GH || 0) : 0;
  const target = chem?.target || 3000;
  const eta = gclEta.value;
  const share = work ? boosted / work : 0;
  const boostStatus = share >= 0.5 ? 'good' : share >= 0.25 ? 'warning' : 'critical';
  const stockStatus = stock / target >= 0.66 ? 'good' : stock / target >= 0.33 ? 'warning' : 'critical';
  return [
    {
      label: `To GCL ${(g.level || 0) + 1}`, icon: faArrowUpRightDots, gauge: true, status: 'neutral',
      value: `${g.progressTotal ? ((g.progress / g.progressTotal) * 100).toFixed(1) : 0}%`,
      sub: eta?.msLeft ? `${fmtDuration(eta.msLeft)} to go` : `${fmtCompact(g.progress || 0)} of ${fmtCompact(g.progressTotal || 0)}`,
      meter: { value: g.progress || 0, max: g.progressTotal || 1, status: 'neutral' },
    },
    {
      label: 'GCL an hour', icon: faArrowTrendUp, status: 'neutral',
      value: eta?.perHour ? fmtCompact(eta.perHour) : '—', sub: 'controller progress, recent rate',
      // The rolling rate the ETA uses: point-to-point steps are lumpy.
      spark: etaTrend(history.value.filter((r) => r.gcl_progress_total > 0), { progress: 'gcl_progress', total: 'gcl_progress_total', level: 'gcl_level' }).perHour.map(([, v]) => v),
    },
    {
      label: 'Upgraders boosted', icon: faFlask, gauge: true, status: boostStatus,
      value: `${Math.round(share * 100)}%`, sub: `${boosted} of ${work} WORK`,
      meter: { value: boosted, max: Math.max(1, work), status: boostStatus, markers: [{ at: work * 0.5, label: 'half boosted' }] },
    },
    ...(chem ? [{
      label: 'Boost stock', icon: faFlask, gauge: true, status: stockStatus,
      value: fmtCompact(stock), sub: `of ${fmtCompact(target)} · GH2O ${fmtCompact(chem.stock?.GH2O || 0)}`,
      meter: { value: stock, max: target, status: stockStatus },
    }] : []),
  ];
});

// Each detail view's answer, in a sentence.
const summary = computed(() => {
  const d = data.value;
  if (!d) return null;
  if (view.value === 'rooms') {
    const flagged = ownedRooms.value.map((r) => ({ r, h: roomHealth(r) })).filter((x) => x.h.level !== 'good');
    return {
      status: roomsStatus.value,
      headline: flagged.length ? `${plural(flagged.length, 'room')} of ${ownedRooms.value.length} to look at` : `All ${ownedRooms.value.length} rooms healthy`,
      detail: flagged.map((x) => `${x.r.name}: ${x.h.reasons[0].text}`).join(' · '),
    };
  }
  if (view.value === 'layout') {
    const m = migration.value;
    const t = m.totals;
    const moving = m.rooms.filter((r) => r.active);
    const stalled = m.rooms.filter((r) => r.stalled);
    return {
      status: tabStatus.value.layout.level,
      headline: moving.length
        ? `${moving.map((r) => `${r.name} ${r.step === 'moving' ? `moving (${r.phase || r.stage}, ${r.moving ?? '?'} left)` : 'banking energy'}`).join('; ')} · ${t.done} of ${t.rooms} done`
        : `Nothing rebuilding · ${t.done} of ${t.rooms} rooms done`,
      detail: [
        stalled.length ? `stalled: ${stalled.map((r) => r.name).join(', ')}` : null,
        m.next ? `next: ${m.next.name} (${fmtCompact(m.next.moveEnergy || 0)} energy)` : null,
        `${fmtCompact(t.energyLeft)} energy and ${fmtCompact(t.structuresLeft)} structures left`,
        m.pilot ? `pilot ${m.pilot.delta <= 0 ? '−' : '+'}${Math.abs(m.pilot.delta).toFixed(2)} CPU` : 'pilot not measured yet',
      ].filter(Boolean).join(' · '),
    };
  }
  if (view.value === 'growth') {
    const g = d.global?.gcl || {};
    const eta = gclEta.value;
    const boosts = factors.value.find((f) => f.key === 'boosts');
    const chem = d.global?.chem;
    return {
      status: tabStatus.value.growth.level,
      headline: eta?.msLeft
        ? `GCL ${(g.level || 0) + 1} in ${fmtDuration(eta.msLeft)}${eta.perHour ? `, at ${fmtCompact(eta.perHour)} progress an hour` : ''}`
        : `GCL ${g.level || 0}: measuring the rate`,
      detail: [
        boosts ? boosts.title.replace(/^Boosts:\s*/, '') : null,
        chem ? (chem.step ? `the chain is making ${chem.step}` : 'the chain is idle') : null,
      ].filter(Boolean).join(' · '),
      tiles: growthTiles.value,
    };
  }
  if (view.value === 'economy') {
    const e = energyTotal.value;
    const short = ownedRooms.value.filter((r) => r.policy === 'deficit' || r.policy === 'bootstrap').length;
    return {
      status: energyStatus.value,
      headline: e && e.in > 0
        ? `Stores ${(e.banked || 0) >= 0 ? 'gaining' : 'drawing down'} ${Math.abs(e.banked || 0).toFixed(0)} a tick; ${Math.round((e.upgrade / e.in) * 100)}% of income reaches controllers`
        : 'No energy flow reported yet',
      detail: [
        short ? `${plural(short, 'room')} in deficit or bootstrap` : 'no room in deficit',
        underCap.value ? `${plural(underCap.value, 'RCL8 room')} held under the 15 cap` : null,
        waste.value.energy.lost ? `${waste.value.energy.lost.toFixed(0)} a tick lost (see Waste)` : null,
      ].filter(Boolean).join(' · '),
      tiles: gaugeTiles.value,
    };
  }
  if (view.value === 'systems') {
    const v = avgCpu.value;
    const h = history.value;
    const b = Number(d.cpu?.bucket) || 0;
    const db = h.length > 1 ? (h.at(-1).cpu_bucket || 0) - (h[0].cpu_bucket || 0) : null;
    return {
      status: worst(cpuMeter.value.status, bucketMeter.value.status),
      headline: `CPU ${v.toFixed(1)} of ${cpuLimit.value}: ${Math.abs(cpuTarget.value - v).toFixed(1)} ${v <= cpuTarget.value ? 'under' : 'over'} the ${cpuTarget.value} target`,
      detail: [
        `bucket ${fmtCompact(b)}${db !== null && Math.abs(db) >= 50 ? ` (${db > 0 ? 'up' : 'down'} ${fmtCompact(Math.abs(db))} over ${range.value === 'all' ? 'all history' : range.value})` : ''}`,
        v > cpuTarget.value ? 'remote creeps stop spawning above the target' : null,
        v >= (d.cpu?.gates?.pixels || 17) ? `no pixels above ${d.cpu?.gates?.pixels || 17}` : null,
      ].filter(Boolean).join(' · '),
      tiles: gaugeTiles.value,
    };
  }
  return null;
});

// Long views: their sections, each with its state where it has one.
const sections = computed(() => ({
  growth: [
    { id: 'sec-gcl', label: 'GCL push' },
    { id: 'sec-chem', label: 'Boost chemistry', status: tabStatus.value.growth.level },
    { id: 'sec-power', label: 'Power' },
    { id: 'sec-colonies', label: 'Colonisation' },
  ],
  economy: [
    { id: 'sec-energy', label: 'Where the energy goes', status: energyStatus.value },
    { id: 'sec-policy', label: 'Room policy' },
    { id: 'sec-buffers', label: 'Buffers' },
    { id: 'sec-remote', label: 'Remote mining' },
    { id: 'sec-colony', label: 'Colony over time' },
  ],
  systems: [
    { id: 'sec-cpu', label: 'CPU', status: cpuMeter.value.status },
    { id: 'sec-cpumap', label: 'CPU over time' },
    { id: 'sec-memory', label: 'Memory' },
  ],
  layout: [
    { id: 'sec-mig', label: 'Migration', status: tabStatus.value.layout.level },
    { id: 'sec-left', label: 'Left to move' },
    { id: 'sec-migtime', label: 'Over time' },
    { id: 'sec-map', label: 'Room map' },
  ],
  rooms: [
    { id: 'sec-matrix', label: 'Health matrix', status: roomsStatus.value },
    { id: 'sec-timeline', label: 'Over time' },
    { id: 'sec-table', label: 'Every room' },
  ],
}[view.value] || []));

// What a folded panel says in one line.
const remoteActive = computed(() => Object.values(data.value?.global?.remote || {}).some((o) => o.active));
const foldSummary = computed(() => {
  const g = data.value?.global || {};
  const chem = g.chem;
  const power = g.power;
  const exp = g.expansion;
  const remote = Object.values(g.remote || {});
  const paused = remote.filter((o) => !o.active).length;
  return {
    chem: chem ? `${chem.hub || ''}${chem.step ? ` making ${chem.step}` : ' idle'}` : '',
    power: power ? `GPL ${power.gpl?.level ?? 0}${power.buyStatus ? ` · ${power.buyStatus}` : ''}` : '',
    colonies: exp ? [exp.target ? `next ${exp.target}` : null, exp.colonies?.length ? plural(exp.colonies.length, 'young colony', 'young colonies') : null].filter(Boolean).join(' · ') : '',
    remote: remote.length ? `${remote.length - paused} active${paused ? `, ${paused} paused` : ''}` : 'none',
    memory: data.value?.memoryBytes ? `${fmtBytes(data.value.memoryBytes)}${Number.isFinite(data.value?.cpu?.overhead) ? ` · ${data.value.cpu.overhead.toFixed(1)} CPU a tick to write at end of tick` : ''}` : '',
  };
});

// ── KPI meters: each value against its limit ──────────────────────────────
const cpuMeter = computed(() => {
  const g = data.value?.cpu?.gates || {};
  const v = avgCpu.value;
  return {
    value: v, max: cpuLimit.value,
    status: cpuStatus(v, { limit: cpuLimit.value, target: cpuTarget.value }),
    markers: [
      { at: g.pixels || cpuLimit.value * 0.85, label: `pixels stop above ${g.pixels || cpuLimit.value * 0.85}` },
      { at: cpuTarget.value, label: `target ${cpuTarget.value}` },
    ],
    caption: `${(cpuTarget.value - v >= 0 ? cpuTarget.value - v : v - cpuTarget.value).toFixed(1)} ${v <= cpuTarget.value ? 'under' : 'over'} the ${cpuTarget.value} target`,
  };
});
const bucketMeter = computed(() => {
  const b = Number(data.value?.cpu?.bucket) || 0;
  return {
    value: b, max: 10000,
    status: bucketStatus(b, avgCpu.value, { limit: cpuLimit.value, target: cpuTarget.value }),
    caption: `${Math.round(b / 100)}% of 10K${b >= 10000 ? ' · full' : ''}`,
  };
});
const gclMeter = computed(() => {
  const g = data.value?.global?.gcl;
  if (!g?.progressTotal) return null;
  return { value: g.progress, max: g.progressTotal, status: 'neutral', caption: `${fmtCompact(g.progress)} of ${fmtCompact(g.progressTotal)} to ${g.level + 1}` };
});
const roomsMeter = computed(() => {
  const level = data.value?.global?.gcl?.level || 0;
  if (!level) return null;
  return { value: ownedRooms.value.length, max: level, status: 'neutral', caption: `${ownedRooms.value.length} of ${level} allowed` };
});
const creditsMeter = computed(() => {
  const c = Number(data.value?.global?.credits) || 0;
  const burn = creditBurn(history.value);
  const days = burn?.daysToFloor;
  // Scale: the floor sits a third of the way along, so the room above it reads.
  const max = Math.max(CREDIT_FLOOR * 3, c);
  return {
    value: c, max,
    status: creditsStatus(c, days),
    markers: [{ at: CREDIT_FLOOR, label: 'mineral buying stops below 1M' }],
    caption: `${fmtCompact(Math.max(0, c - CREDIT_FLOOR))} above the 1M reserve`,
  };
});

const creditsDelta = computed(() => {
  const h = history.value;
  if (h.length < 2) return null;
  const d = h.at(-1).credits - h[0].credits;
  return { text: fmtSigned(d), direction: d > 0 ? 'up' : d < 0 ? 'down' : 'flat', good: d === 0 ? null : d > 0 };
});

const marketSub = computed(() => {
  const m = data.value?.global?.market;
  const burn = creditBurn(history.value);
  if (burn && burn.perDay < 0) {
    const perDay = `${fmtCompact(-burn.perDay)}/day spent`;
    return burn.daysToFloor !== null ? `${perDay} · 1M reserve in ${burn.daysToFloor.toFixed(1)}d` : perDay;
  }
  if (!m) return '';
  const parts = [];
  // A window's spend only while that buyer is buying: a stopped one kept
  // showing its last window ("196.6K on energy" a day after ECO-25).
  if (m.energySpent && !/^not buying/.test(m.energyBuyStatus || '')) parts.push(`${fmtCompact(m.energySpent)} on energy`);
  if (m.boostSpent && !/no acceptable order/.test(m.boostBuyStatus || '')) parts.push(`${fmtCompact(m.boostSpent)} on boosts`);
  if (parts.length) return `spent ${parts.join(', ')}`;
  // Not buying: say why (the bot reports the reason), so a silent buyer
  // is visible.
  if (!m.energyBuyStatus) return 'no buying this window';
  return /^not buying/.test(m.energyBuyStatus) ? m.energyBuyStatus : `not buying: ${m.energyBuyStatus}`;
});

// The colony as /api/summary sees it, and the setting changes it calls for
// (OPS-01): the Controls view and its tab read these.
const colonySummary = computed(() => (data.value ? buildSummary({ data: { ...data.value, rooms: rooms.value }, history: history.value, roomSeries: roomSeries.value, range: range.value, now: now.value }) : null));
const advice = computed(() => suggestions(colonySummary.value, data.value?.global?.strategy?.values || null));

// The migration onto modular plans (LAY-05): where each room stands.
const migration = computed(() => migrationReport(data.value ? { ...data.value, rooms: rooms.value } : null, roomSeries.value, now.value));
const layoutFocus = ref(null);

const ALERT_ORDER = { critical: 0, warning: 1, info: 2 };
const alerts = computed(() => [
  ...buildAlerts({ data: data.value ? { ...data.value, rooms: rooms.value } : null, history: history.value }),
  ...migration.value.alerts,
].sort((a, b) => ALERT_ORDER[a.level] - ALERT_ORDER[b.level]));
// ── Overview vitals: one tile per area, each going to its view ────────────
const energyTotal = computed(() => data.value?.global?.energy?.total || null);
const factors = computed(() => limitingFactors(data.value ? { ...data.value, rooms: rooms.value } : null));
const energyLever = computed(() => factors.value.find((f) => f.key === 'energy') || null);
const underCap = computed(() => underCapRooms(ownedRooms.value).length);
const roomLevels = computed(() => ownedRooms.value.map((r) => roomHealth(r).level));
const roomsStatus = computed(() => roomLevels.value.reduce((l, x) => worst(l, x), 'good'));
const roomsFlagged = computed(() => roomLevels.value.filter((l) => l !== 'good').length);

const energyStatus = computed(() => {
  const e = energyTotal.value;
  return energyStatusOf({
    shortRooms: ownedRooms.value.filter(isShort).length,
    upgradeShare: e && e.in > 0 ? e.upgrade / e.in : null,
    energyLever: energyLever.value,
  });
});

const vitals = computed(() => {
  const d = data.value;
  if (!d) return [];
  const g = d.global?.gcl || {};
  const gclPct = g.progressTotal ? (g.progress / g.progressTotal) * 100 : 0;
  const eta = gclEta.value;
  const e = energyTotal.value;
  const level = g.level || 0;
  const free = level - ownedRooms.value.length;
  const gclRateDown = (d.global?.watchdog || []).some((f) => f.code === 'gcl-rate');
  return [
    {
      label: 'GCL', icon: faArrowUpRightDots, to: 'growth', toLabel: 'Growth',
      value: level, unit: `${gclPct.toFixed(1)}% → ${level + 1}`,
      sub: eta?.msLeft ? `next in ${fmtDuration(eta.msLeft)}${eta.perHour ? ` · ${fmtCompact(eta.perHour)}/h` : ''}` : 'measuring the rate…',
      status: gclRateDown ? 'warning' : 'neutral',
      meter: gclMeter.value,
      spark: history.value.filter((r) => r.gcl_progress_total).map((r) => r.gcl_progress / r.gcl_progress_total),
    },
    {
      label: 'CPU', icon: faMicrochip, to: 'systems', toLabel: 'Systems',
      value: avgCpu.value.toFixed(1), unit: `/ ${cpuLimit.value}`,
      sub: `target ${cpuTarget.value} · bucket ${fmtCompact(d.cpu?.bucket || 0)}${bucketMeter.value.status !== 'good' ? ' and low' : ''}`,
      status: worst(cpuMeter.value.status, bucketMeter.value.status), meter: cpuMeter.value,
      spark: history.value.map((r) => r.cpu_used),
    },
    {
      label: 'Waste', icon: faFire, to: 'waste', toLabel: 'Waste',
      value: waste.value.energy.lost.toFixed(0), unit: '/t energy lost',
      sub: [
        waste.value.energy.potential ? `${Math.round((waste.value.energy.lost / waste.value.energy.potential) * 100)}% of ${waste.value.energy.capKnown ? 'source energy' : 'income'}` : null,
        waste.value.measured ? `${waste.value.cpu.lost.toFixed(1)} CPU lost` : null,
      ].filter(Boolean).join(' · ') || 'from the ledger',
      status: wasteStatus.value,
      meter: waste.value.energy.potential ? { value: waste.value.energy.lost, max: waste.value.energy.potential, status: wasteStatus.value } : null,
      spark: history.value.map((r) => {
        const m = r.metrics || {};
        if (m.energy_other === undefined) return null;
        return (m.waste_unharvested || 0) + Math.max(0, (m.energy_other || 0) - (m.waste_decay || 0)) + (m.energy_linkLoss || 0) + (m.waste_decay || 0) + (m.waste_early || 0);
      }),
    },
    {
      label: 'Energy', icon: faBolt, to: 'economy', toLabel: 'Economy',
      value: e ? fmtSigned(e.banked || 0, (n) => n.toFixed(0)) : '—', unit: e ? '/t banked' : '',
      sub: [
        e && e.in > 0 ? `${Math.round((e.upgrade / e.in) * 100)}% upgrading` : 'no energy flow reported',
        underCap.value ? `${underCap.value} under cap` : null,
      ].filter(Boolean).join(' · '),
      status: energyStatus.value,
      meter: e && e.in > 0 ? { value: e.upgrade, max: e.in, status: energyStatus.value, markers: [{ at: e.in * 0.6, label: '60% to controllers' }] } : null,
      spark: history.value.map((r) => r.metrics?.energy_banked ?? null),
    },
    {
      label: 'Rooms', icon: faLayerGroup, to: 'rooms', toLabel: 'Rooms',
      value: ownedRooms.value.length, unit: `/ ${level || '—'}`,
      sub: [roomsFlagged.value ? `${roomsFlagged.value} to look at` : 'all healthy', free > 0 ? `${free} free slot${free === 1 ? '' : 's'}` : 'at GCL cap'].join(' · '),
      status: roomsStatus.value,
      meter: ownedRooms.value.length ? { value: ownedRooms.value.length - roomsFlagged.value, max: ownedRooms.value.length, status: roomsStatus.value } : null,
      spark: history.value.map((r) => r.owned_rooms || r.total_rooms),
    },
    {
      label: 'Credits', icon: faCoins, to: 'economy', toLabel: 'Economy',
      value: fmtCompact(d.global?.credits || 0),
      delta: creditsDelta.value,
      sub: marketSub.value,
      status: creditsMeter.value.status, meter: creditsMeter.value,
      spark: history.value.map((r) => r.credits),
    },
  ];
});

// Energy lost against what the sources give: under 8% is fine, over 15% a problem.
const waste = computed(() => wasteReport(data.value ? { ...data.value, rooms: rooms.value } : null, { avgCpu: avgCpu.value, history: history.value }));
const wasteStatus = computed(() => wasteStatusOf(waste.value.energy.lost, waste.value.energy.potential));

// ── View tabs: each one's state, so a problem shows before it is opened ───
const TONE_LEVEL = { rose: 'critical', amber: 'warning', emerald: 'good' };
const tabStatus = computed(() => {
  const al = alerts.value.filter((a) => a.level !== 'info');
  const boosts = factors.value.find((f) => f.key === 'boosts');
  return {
    overview: { count: al.length || null, level: al.reduce((l, a) => worst(l, a.level), 'good') },
    rooms: { count: roomsFlagged.value || null, level: roomsStatus.value },
    growth: { level: boosts ? TONE_LEVEL[boosts.tone] || 'good' : 'good' },
    economy: { level: worst(energyStatus.value, creditsMeter.value.status) },
    systems: { level: worst(cpuMeter.value.status, bucketMeter.value.status) },
    waste: { level: wasteStatus.value === 'neutral' ? 'good' : wasteStatus.value },
    layout: { level: migration.value.alerts.reduce((l, a) => worst(l, a.level === 'info' ? 'good' : a.level), 'good') },
    controls: {
      count: advice.value.filter((a) => a.level !== 'info').length || null,
      level: advice.value.reduce((l, a) => worst(l, a.level === 'info' ? 'good' : a.level), 'good'),
    },
  };
});

// ── drawer ─────────────────────────────────────────────────────────────────
const drawerRoom = computed(() => rooms.value.find((r) => r.name === drawerRoomName.value) || null);
function openRoom(name) { drawerRoomName.value = name; }
</script>
