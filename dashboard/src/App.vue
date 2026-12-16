<template>
  <div class="min-h-screen">
    <AppHeader
      v-model:range="range"
      v-model:shard="shard"
      v-model:view="view"
      :views="VIEWS"
      :badges="{ overview: alertBadge }"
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

        <div class="rise">
          <h2 class="text-xl font-extrabold tracking-tight text-slate-900">{{ currentView.title }}</h2>
          <p class="mt-0.5 text-sm text-slate-500">{{ currentView.blurb }}</p>
        </div>

        <!-- Each detail view leads with its headline ratios as gauges. -->
        <section v-if="gauges.length" :key="`gauges-${view}`" class="rise grid grid-cols-2 gap-4 md:grid-cols-3" style="animation-delay: 20ms">
          <GaugeChart v-for="g in gauges" :key="g.label" v-bind="g" />
        </section>

        <!-- ── Overview: how are we doing, on one screen ─────────────────── -->
        <template v-if="view === 'overview'">
          <OverviewHero class="rise" style="animation-delay: 30ms" :data="{ ...data, rooms }" :eta="gclEta" :cpu="avgCpu" :cpuTarget="cpuTarget" :cpuLimit="cpuLimit" />

          <section class="rise grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6" style="animation-delay: 60ms">
            <KpiCard
              label="CPU" :icon="faMicrochip" :tone="cpuTone"
              :value="avgCpu.toFixed(1)" :unit="`/ ${cpuLimit}`"
              :sub="cpuSub"
              :meter="cpuMeter"
              :spark="history.map((r) => r.cpu_used)"
              info="Average CPU per tick over the selected range, from the bucket's change (a pixel adds 10,000 back): what the game charges, end-of-tick Memory writes included. 'bot avg' is the bot's own 100-tick average, which since 2026-12-14 adds the end-of-tick overhead it learns from the bucket, so the two should agree. Pixels are generated below 17; the target is 18, the extra CPU going to remote mining."
            />
            <KpiCard
              label="Bucket" :icon="faBucket" :tone="bucketTone"
              :value="fmtCompact(data.cpu.bucket)"
              :sub="pixelsSub"
              :meter="bucketMeter"
              :spark="history.map((r) => r.cpu_bucket)"
              info="Banked CPU. With pixel generation on, it cycles 0 → 10,000 by design; a bucket that stays low while CPU is above the limit is the problem."
            />
            <KpiCard
              label="GCL" :icon="faArrowUpRightDots" tone="violet"
              :value="data.global?.gcl?.level || 0"
              :sub="gclSub"
              :meter="gclMeter"
              :spark="history.filter((r) => r.gcl_progress_total).map((r) => r.gcl_progress / r.gcl_progress_total)"
              info="Global control level: each level is one more room you may claim. The ETA uses the progress rate across the range."
            />
            <KpiCard
              label="Rooms" :icon="faLayerGroup" tone="sky"
              :value="ownedRooms.length" :unit="`/ ${data.global?.gcl?.level || '—'}`"
              :sub="roomsSub"
              :meter="roomsMeter"
              :spark="history.map((r) => r.owned_rooms || r.total_rooms)"
              info="Rooms owned against the GCL cap. A free slot means the colony may expand."
            />
            <KpiCard
              label="Creeps" :icon="faUsers" tone="indigo"
              :value="fmtInt(data.totals?.creeps || 0)"
              :sub="data.cpuPerCreep ? `${data.cpuPerCreep.toFixed(3)} CPU each` : ''"
              :spark="history.map((r) => r.total_creeps)"
              info="Total creeps and CPU per creep. One game action costs 0.2 CPU, so ~0.2 per creep is near the floor."
            />
            <KpiCard
              label="Credits" :icon="faCoins" tone="emerald"
              :value="fmtCompact(data.global?.credits || 0)"
              :delta="creditsDelta"
              :sub="marketSub"
              :meter="creditsMeter"
              :spark="history.map((r) => r.credits)"
              info="Market credits, with the change over the selected range, what the bot spends a day, and how long until the 1M reserve, below which it stops buying chain minerals (energy is bought only above 150M)."
            />
          </section>

          <LimitingPanel class="rise" style="animation-delay: 90ms" :data="{ ...data, rooms }" />

          <AlertsPanel class="rise" style="animation-delay: 120ms" :alerts="alerts" @open-room="openRoom" />
        </template>

        <!-- ── Growth: GCL and the boosts that speed it up ───────────────── -->
        <!-- Keyed by range: a range switch remounts the time-series charts. Updated
             in place, ApexCharts kept the old range's axes (a 24h series drawn on
             the 1h x-axis, its y-axis clipped). The key is the range of the data
             on screen, so the remount comes with the new data, not before it.
             Refreshes still update in place. -->
        <template v-else-if="view === 'growth'">
          <GclPanel :key="`gcl-${loadedRange}`" class="rise" style="animation-delay: 30ms" :history="history" :roomSeries="roomSeries" :rooms="rooms" :boostStatus="data.global?.market?.boostBuyStatus || null" :chem="data.global?.chem || null" :gclExport="data.global?.gclExport || []" />
          <ChemPanel :key="`chem-${loadedRange}`" class="rise" style="animation-delay: 60ms" :chem="data.global?.chem || null" :rooms="rooms" :tickMs="tickMs" :tick="data.tick || 0" :history="history" />
          <PowerPanel class="rise" style="animation-delay: 90ms" :power="data.global?.power || null" />
          <ColonisationPanel class="rise" style="animation-delay: 120ms" :expansion="data.global?.expansion || null" :tick="data.tick || 0" :tickMs="tickMs" />
        </template>

        <!-- ── Economy: where the energy comes from and goes ─────────────── -->
        <template v-else-if="view === 'economy'">
          <EnergyPanel class="rise" style="animation-delay: 30ms" :energy="data.global?.energy || null" />
          <PolicyTimeline :key="`policy-${loadedRange}`" class="rise" style="animation-delay: 60ms" :roomSeries="roomSeries" :ownedRooms="ownedRooms.map((r) => r.name)" />
          <section :key="`econ-${loadedRange}`" class="rise grid items-start gap-5 xl:grid-cols-2" style="animation-delay: 90ms">
            <RoomBuffers :rooms="rooms" @open="openRoom" />
            <div class="flex flex-col gap-5">
              <RemotePanel :remote="data.global?.remote || {}" :cpu="data.cpu || null" />
              <ColonyPanel :history="history" :roomSeries="roomSeries" :ownedRooms="ownedRooms.map((r) => r.name)" />
            </div>
          </section>
        </template>

        <!-- ── Layout: plans, rebuild stages and costs ───────────────────── -->
        <template v-else-if="view === 'layout'">
          <ErrorBoundary><LayoutView class="rise" :rooms="rooms" :layout="data.global?.layout || null" @refresh="fetchStats(true)" /></ErrorBoundary>
        </template>

        <!-- ── Systems: CPU and every room ───────────────────────────────── -->
        <template v-else>
          <CpuPanel :key="`cpu-${loadedRange}`" class="rise" style="animation-delay: 30ms" :history="history" :data="data" />
          <MemoryPanel class="rise" style="animation-delay: 50ms" :memory="data.global?.memory || null" :overhead="data.cpu?.overhead ?? null" :tick="data.tick || 0" />
          <RoomsTable class="rise" style="animation-delay: 60ms" :rooms="rooms" :roomSeries="roomSeries" @open="openRoom" />
        </template>

        <p class="pb-2 text-center text-xs text-slate-400">
          {{ history.length }} points over {{ rangeLabel }}<span v-if="bucketMs"> · one point per {{ fmtDuration(bucketMs) }}</span>
          <span v-if="data.memoryBytes"> · Memory {{ fmtBytes(data.memoryBytes) }}</span>
        </p>
      </template>
    </main>

    <RoomDrawer :open="!!drawerRoom" :room="drawerRoom" :series="drawerRoom ? (roomSeries[drawerRoom.name] || []) : []" @close="drawerRoomName = null" />
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  faMicrochip, faBucket, faArrowUpRightDots, faLayerGroup, faUsers, faCoins, faPlugCircleXmark, faClockRotateLeft,
} from '@fortawesome/free-solid-svg-icons';
import AppHeader from './components/AppHeader.vue';
import KpiCard from './components/KpiCard.vue';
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
import OverviewHero from './components/OverviewHero.vue';
import RoomBuffers from './components/RoomBuffers.vue';
import GaugeChart from './components/GaugeChart.vue';
import MemoryPanel from './components/MemoryPanel.vue';
import PowerPanel from './components/PowerPanel.vue';
import ColonisationPanel from './components/ColonisationPanel.vue';
import LayoutView from './components/LayoutView.vue';
import ErrorBoundary from './components/ErrorBoundary.vue';
import { isDark } from './lib/theme.js';
import { fmtInt, fmtCompact, fmtDuration, fmtBytes, fmtSigned } from './lib/format.js';
import { buildAlerts, currentEta, msPerTick, trueCpu, creditBurn, CREDIT_FLOOR } from './lib/derive.js';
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
    blurb: 'Progress to the next GCL, what holds it back, and anything that needs attention.' },
  { key: 'growth', label: 'Growth', title: 'GCL and boosts',
    blurb: 'Where controller progress comes from, room by room, and the boost chemistry that multiplies it.' },
  { key: 'economy', label: 'Economy', title: 'Energy',
    blurb: 'Where the energy comes from and goes, which rooms run short, remote mining and the colony over time.' },
  { key: 'systems', label: 'Systems', title: 'CPU and rooms',
    blurb: 'CPU against its limit and target, where it goes, and every room in detail.' },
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
});
onUnmounted(() => { clearInterval(pollTimer); clearInterval(clockTimer); });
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
const cpuTone = computed(() => (avgCpu.value > cpuLimit.value ? 'rose' : avgCpu.value > cpuTarget.value ? 'amber' : 'emerald'));
const cpuSub = computed(() => {
  const parts = [];
  const botAvg = data.value?.cpu?.avg;
  if (Number.isFinite(botAvg)) {
    const oh = data.value?.cpu?.overhead;
    parts.push(Number.isFinite(oh) && oh > 0 ? `bot avg ${botAvg.toFixed(1)} (+${oh.toFixed(1)} end of tick)` : `bot avg ${botAvg.toFixed(1)}`);
  }
  parts.push(`now ${Number(data.value?.cpu?.used || 0).toFixed(1)}`);
  parts.push(`target ${cpuTarget.value}`);
  return parts.join(' · ');
});
const bucketTone = computed(() => ((data.value?.cpu?.bucket ?? 10000) < 1000 && avgCpu.value > cpuLimit.value ? 'rose' : 'sky'));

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
const gclSub = computed(() => {
  const g = data.value?.global?.gcl;
  if (!g?.progressTotal) return '';
  const pct = `${Math.round((g.progress / g.progressTotal) * 100)}%`;
  return gclEta.value?.msLeft ? `${pct} · next in ${fmtDuration(gclEta.value.msLeft)}` : pct;
});

// ── Gauges: each detail view's headline ratios ─────────────────────────────
const shareStatus = (share, good, warn) => (share >= good ? 'good' : share >= warn ? 'warning' : 'critical');

const gauges = computed(() => {
  const d = data.value;
  if (!d) return [];
  const owned = ownedRooms.value;
  if (view.value === 'growth') {
    const g = d.global?.gcl || {};
    const work = owned.reduce((n, r) => n + (r.upgradeWork || 0), 0);
    const boosted = owned.reduce((n, r) => n + (r.boostedWork || 0), 0);
    const chem = d.global?.chem;
    const stock = chem ? (chem.stock?.GH2O || 0) + (chem.stock?.GH || 0) : 0;
    const target = chem?.target || 3000;
    const eta = gclEta.value;
    return [
      {
        label: `To GCL ${(g.level || 0) + 1}`, value: g.progress || 0, max: g.progressTotal || 1,
        display: `${g.progressTotal ? ((g.progress / g.progressTotal) * 100).toFixed(1) : 0}%`,
        caption: eta?.msLeft ? `~${fmtDuration(eta.msLeft)} to go` : `${fmtCompact(g.progress || 0)} of ${fmtCompact(g.progressTotal || 0)}`,
        status: 'neutral',
      },
      {
        label: 'Upgrader WORK boosted', value: boosted, max: Math.max(1, work),
        display: `${work ? Math.round((boosted / work) * 100) : 0}%`,
        caption: `${boosted} of ${work} WORK`, status: shareStatus(work ? boosted / work : 0, 0.5, 0.25),
      },
      ...(chem ? [{
        label: 'Boost stock', value: stock, max: target, display: fmtCompact(stock),
        caption: `of ${fmtCompact(target)} target · GH2O ${fmtCompact(chem.stock?.GH2O || 0)}`,
        status: shareStatus(stock / target, 0.66, 0.33),
      }] : []),
    ];
  }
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

// ── KPI meters: each value against its limit ──────────────────────────────
const cpuMeter = computed(() => {
  const g = data.value?.cpu?.gates || {};
  const v = avgCpu.value;
  return {
    value: v, max: cpuLimit.value,
    status: v > cpuLimit.value ? 'critical' : v > cpuTarget.value ? 'warning' : 'good',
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
    status: b < 1000 ? 'critical' : b < 3000 ? 'warning' : 'good',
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
    status: c < CREDIT_FLOOR ? 'critical' : days !== null && days !== undefined && days < 3 ? 'critical' : days !== null && days !== undefined && days < 7 ? 'warning' : 'good',
    markers: [{ at: CREDIT_FLOOR, label: 'mineral buying stops below 1M' }],
    caption: `${fmtCompact(Math.max(0, c - CREDIT_FLOOR))} above the 1M reserve`,
  };
});

const roomsSub = computed(() => {
  const free = (data.value?.global?.gcl?.level || 0) - ownedRooms.value.length;
  return free > 0 ? `${free} free slot${free === 1 ? '' : 's'}` : 'at the GCL cap';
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
  return m.energyBuyStatus ? `not buying: ${m.energyBuyStatus}` : 'no buying this window';
});

const alerts = computed(() => buildAlerts({ data: data.value ? { ...data.value, rooms: rooms.value } : null, history: history.value }));
// The Overview tab's badge: critical and warning alerts.
const alertBadge = computed(() => alerts.value.filter((a) => a.level !== 'info').length || null);

// ── drawer ─────────────────────────────────────────────────────────────────
const drawerRoom = computed(() => rooms.value.find((r) => r.name === drawerRoomName.value) || null);
function openRoom(name) { drawerRoomName.value = name; }
</script>
