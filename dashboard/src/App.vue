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
      :previews="previews"
      :notify="notifyState"
      @refresh="refreshAll"
      @search="paletteOpen = true"
      @notify="toggleNotify"
    />

    <!-- Keyed by theme: charts take their colours when built, so a theme
         switch rebuilds them. -->
    <main :key="isDark ? 'dark' : 'light'" class="mx-auto flex w-full max-w-[1400px] flex-col gap-5 px-4 py-8 sm:px-8">
      <!-- Loading: the Overview's shape, so nothing jumps when data lands. -->
      <template v-if="!data && status === 'loading'">
        <div class="flex flex-col gap-2"><div class="skeleton h-6 w-64"></div><div class="skeleton h-4 w-96 max-w-full"></div></div>
        <div class="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 lg:grid-cols-4">
          <div v-for="i in 4" :key="i" class="flex flex-col gap-3 bg-white p-5"><div class="skeleton h-3 w-20"></div><div class="skeleton h-7 w-28"></div><div class="skeleton h-3 w-32"></div></div>
        </div>
        <div class="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
          <FocusChart :metrics="[]" loading />
          <AttentionQueue loading />
        </div>
        <RoomsOverview loading />
      </template>

      <!-- Error with nothing to show. -->
      <div v-else-if="!data" class="card flex flex-col items-center px-6 py-20 text-center">
        <font-awesome-icon class="text-[20px] text-slate-400" />
        <p class="mt-3 text-[15px] font-medium text-slate-900">Can't reach the stats API</p>
        <p class="mt-1 max-w-md font-mono text-[12px] text-slate-500">{{ errorMessage }}</p>
        <button type="button" class="btn-primary mt-5" @click="refreshAll">Try again</button>
      </div>

      <template v-else>
        <div v-if="status === 'stale'" role="status" class="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-[13px] text-amber-800">
          <font-awesome-icon class="text-[11px]" /> Showing the last good snapshot: <span class="font-mono text-[12px]">{{ errorMessage }}</span>
          <button type="button" class="ml-auto text-[12px] font-medium underline-offset-2 hover:underline" @click="refreshAll">Retry</button>
        </div>

        <div v-if="view !== 'overview'" class="rise">
          <h1 class="text-[22px] font-semibold tracking-[-0.02em] text-slate-900">{{ currentView.title }}</h1>
          <p class="mt-1 max-w-3xl text-[13px] text-slate-500">{{ currentView.blurb }}</p>
        </div>

        <!-- Each detail view leads with its answer: a sentence and its headline
             numbers. Long views get a bar to jump between their sections. -->
        <ViewSummary v-if="summary && view !== 'waste' && view !== 'controls'" :key="`summary-${view}`" class="rise" style="animation-delay: 20ms" v-bind="summary" />
        <SectionNav v-if="sections.length > 1" :key="`nav-${view}`" :sections="sections" />

        <!-- ── Overview: decide in a glance ──────────────────────────────────
             The verdict first, then the vital signs (each one a way into its
             view), then every room and what holds GCL back. -->
        <template v-if="view === 'overview'">
          <!-- 1. The answer: does anything need me? -->
          <section class="rise flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
            <div class="min-w-0">
              <h1 class="flex items-center gap-2.5 text-[22px] font-semibold tracking-[-0.02em] text-slate-900">
                {{ verdict.headline }}
                <StatusPill v-if="verdict.level !== 'good'" :level="verdict.level" />
              </h1>
              <p class="mt-1 text-[13px] text-slate-500">{{ verdict.detail }}</p>
            </div>
            <p class="font-mono text-[11px] text-slate-400">
              tick {{ fmtInt(data.tick || 0) }}<span v-if="lastUpdated"> · {{ fmtTime(lastUpdated) }}</span>
            </p>
          </section>

          <!-- 2. Four decision metrics; one selected drives the chart. -->
          <section class="rise grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-2 xl:grid-cols-4" style="animation-delay: 30ms" aria-label="Key metrics">
            <KpiCard v-for="k in kpis" :key="k.key" v-bind="k" :selected="focusKey === k.key" @select="focusKey = k.key" @go="go(k.to)" />
          </section>

          <!-- 3. The workspace: the focal chart beside the action queue. -->
          <section class="rise grid grid-cols-1 items-stretch gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]" style="animation-delay: 60ms">
            <FocusChart v-model="focusKey" :metrics="focusMetrics" :rangeLabel="rangeLabel" :rangeKey="loadedRange || ''" :loading="!loadedRange" />
            <AttentionQueue :items="queueItems" @act="actOn" />
          </section>

          <RoomsOverview class="rise" style="animation-delay: 90ms" :rooms="rooms" :roomSeries="roomSeries" :flags="roomFlags" @open="openRoom" @all="go('rooms')" />

          <!-- 4. Context, on demand. -->
          <section class="rise grid grid-cols-1 items-start gap-5 xl:grid-cols-2" style="animation-delay: 120ms">
            <Fold id="ov-limits" title="What limits GCL" :summary="limitSummary">
              <LimitingPanel :data="{ ...data, rooms }" @go="go" />
            </Fold>
            <Fold id="ov-forecast" title="Coming up" :summary="forecastSummary">
              <ForecastStrip :items="forecastList" @open-room="openRoom" @go="go" />
            </Fold>
          </section>
          <Fold v-if="changeList.length || unusualList.length" id="ov-changes" class="rise" title="What moved" :summary="changesSummary" folded>
            <ChangesStrip :changes="changeList" :unusual="unusualList" :since="seenPrev?.ts || null" @seen="markSeen" @open-room="openRoom" @go="go" />
          </Fold>
          <Fold v-if="compareData" id="ov-week" class="rise" title="This week vs last" folded>
            <WeekCompare :compare="compareData" />
          </Fold>
        </template>

        <!-- ── Rooms: every room, sortable ───────────────────────────────── -->
        <template v-else-if="view === 'rooms'">
          <RoomHighlights id="sec-highlights" class="fold rise" style="animation-delay: 25ms" :rooms="rooms" :roomSeries="roomSeries" :rangeLabel="rangeLabel" @open="openRoom" />
          <Fold id="sec-worldmap" title="Map" class="rise" style="animation-delay: 28ms">
            <RoomMap :rooms="rooms" :roomSeries="roomSeries" :remote="data.global?.remote || {}" :expansion="data.global?.expansion || null" @open="openRoom" />
          </Fold>
          <Fold id="sec-upgraders" title="Spawns and upgraders" :summary="foldSummary.upgraders" class="rise" style="animation-delay: 29ms">
            <UpgraderPanel :rooms="rooms" :roomSeries="roomSeries" :rangeLabel="rangeLabel" @open="openRoom" />
          </Fold>
          <Fold id="sec-value" title="Value per room" :summary="foldSummary.value" class="rise" style="animation-delay: 29ms">
            <RoomValue :rooms="rooms" :roomSeries="roomSeries" :ledger="data.global?.energy?.rooms || {}" :rangeLabel="rangeLabel" @open="openRoom" />
          </Fold>
          <Fold id="sec-matrix" title="Room health matrix" class="rise" style="animation-delay: 30ms">
            <RoomMatrix :rooms="rooms" :roomSeries="roomSeries" :ledger="data.global?.energy?.rooms || {}" @open="openRoom" />
          </Fold>
          <Fold id="sec-timeline" title="Rooms over time" class="rise" style="animation-delay: 60ms">
            <RoomTimeline :key="`timeline-${loadedRange}`" :rooms="rooms" :roomSeries="roomSeries" @open="openRoom" />
          </Fold>
          <Fold id="sec-table" title="Every room" class="rise" style="animation-delay: 90ms">
            <RoomsOverview detailed title="Every room" :rooms="rooms" :roomSeries="roomSeries" :flags="roomFlags" @open="openRoom" />
          </Fold>
        </template>

        <!-- ── Growth: GCL and the boosts that speed it up ───────────────── -->
        <!-- Keyed by range: a range switch remounts the time-series charts. Updated
             in place, ApexCharts kept the old range's axes (a 24h series drawn on
             the 1h x-axis, its y-axis clipped). The key is the range of the data
             on screen, so the remount comes with the new data, not before it.
             Refreshes still update in place. -->
        <template v-else-if="view === 'growth'">
          <Fold id="sec-gcl" title="GCL push" class="rise" style="animation-delay: 30ms">
            <GclPanel :key="`gcl-${loadedRange}`" :history="history" :roomSeries="roomSeries" :rooms="rooms" :boostStatus="data.global?.market?.boostBuyStatus || null" :chem="data.global?.chem || null" :gclExport="data.global?.gclExport || []" />
          </Fold>
          <Fold id="sec-chem" title="Boost chemistry" :summary="foldSummary.chem" class="rise" style="animation-delay: 60ms">
            <ChemPanel :key="`chem-${loadedRange}`" :chem="data.global?.chem || null" :rooms="rooms" :tickMs="tickMs" :tick="data.tick || 0" :history="history" />
          </Fold>
          <Fold id="sec-power" title="Power" :summary="foldSummary.power" folded class="rise" style="animation-delay: 90ms">
            <PowerPanel :power="data.global?.power || null" />
          </Fold>
          <Fold id="sec-colonies" title="Colonisation" :summary="foldSummary.colonies" folded class="rise" style="animation-delay: 120ms">
            <ColonisationPanel :expansion="data.global?.expansion || null" :tick="data.tick || 0" :tickMs="tickMs" />
          </Fold>
        </template>

        <!-- ── Economy: where the energy comes from and goes ─────────────── -->
        <template v-else-if="view === 'economy'">
          <Fold id="sec-energy" title="Where the energy goes" class="rise" style="animation-delay: 30ms">
            <EnergyPanel :energy="data.global?.energy || null" />
          </Fold>
          <Fold id="sec-credits" title="Where the credits go" :summary="foldSummary.credits" class="rise" style="animation-delay: 40ms">
            <CreditsPanel :flow="data.global?.creditFlow || null" :tickMs="tickMs" @setting="(k) => goTo('controls', `set-${k}`)" />
          </Fold>
          <Fold id="sec-minerals" title="Minerals" :summary="foldSummary.minerals" class="rise" style="animation-delay: 50ms">
            <MineralsPanel :rooms="rooms" :flow="data.global?.creditFlow || null" :tickMs="tickMs" @open="openRoom" />
          </Fold>
          <Fold id="sec-policy" title="Room policy" class="rise" style="animation-delay: 60ms">
            <PolicyTimeline :key="`policy-${loadedRange}`" :roomSeries="roomSeries" :ownedRooms="ownedRooms.map((r) => r.name)" />
          </Fold>
          <section :key="`econ-${loadedRange}`" class="rise grid grid-cols-1 items-start gap-5 xl:grid-cols-2" style="animation-delay: 90ms">
            <Fold id="sec-buffers" title="Buffers">
              <RoomBuffers :rooms="rooms" @open="openRoom" />
            </Fold>
            <div class="flex flex-col gap-5">
              <Fold id="sec-remote" title="Remote mining" :summary="foldSummary.remote" :folded="!remoteActive">
                <RemotePanel :remote="data.global?.remote || {}" :cpu="data.cpu || null" />
              </Fold>
              <Fold id="sec-colony" title="Colony over time">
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
          <ErrorBoundary><ControlsView :data="{ ...data, rooms }" :summary="colonySummary" @refresh="fetchStats(true); fetchImpacts(true)" /></ErrorBoundary>
          <ChangeImpact class="rise" style="animation-delay: 60ms" :impacts="impactData" />
        </template>

        <!-- ── Layout: plans, rebuild stages and costs ───────────────────── -->
        <template v-else-if="view === 'layout'">
          <ErrorBoundary><MigrationTracker class="rise" style="animation-delay: 30ms" :report="migration" :allControl="layoutViewRef?.allControl || null" @toggle-all="layoutViewRef?.toggleAll()" @open="(n) => (layoutFocus = { name: n })" /></ErrorBoundary>
          <ErrorBoundary><LayoutView ref="layoutViewRef" class="rise" style="animation-delay: 60ms" :rooms="rooms" :layout="data.global?.layout || null" :focus="layoutFocus" @refresh="fetchStats(true)" /></ErrorBoundary>
        </template>

        <!-- ── Systems: CPU and memory ───────────────────────────────────── -->
        <template v-else>
          <SystemsHighlights id="sec-sysover" class="fold rise" style="animation-delay: 25ms" :data="{ ...data, rooms }" :history="history" :rangeLabel="rangeLabel" @open="openRoom" @section="(id) => goTo('systems', id)" />
          <Fold id="sec-cpu" title="CPU" class="rise" style="animation-delay: 30ms">
            <CpuPanel :key="`cpu-${loadedRange}`" :history="history" :data="data" />
          </Fold>
          <Fold id="sec-cpumap" title="Where CPU went, over time" class="rise" style="animation-delay: 40ms">
            <CpuOverTime :key="`cpumap-${loadedRange}`" :history="history" :target="cpuTarget" />
          </Fold>
          <Fold id="sec-intents" title="Intents and logic by role" class="rise" style="animation-delay: 45ms">
            <IntentsPanel :profile="data.global?.profile || null" />
          </Fold>
          <Fold id="sec-memory" title="Memory" :summary="foldSummary.memory" folded class="rise" style="animation-delay: 50ms">
            <MemoryPanel :memory="data.global?.memory || null" :overhead="data.cpu?.overhead ?? null" :tick="data.tick || 0" />
          </Fold>
        </template>

        <footer class="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 text-[12px] text-slate-400">
          <span>
            {{ history.length }} points over {{ rangeLabel }}<span v-if="bucketMs"> · one per {{ fmtDuration(bucketMs) }}</span><span v-if="data.memoryBytes"> · Memory {{ fmtBytes(data.memoryBytes) }}</span>
          </span>
          <span class="hidden items-center gap-1.5 sm:inline-flex">
            <kbd class="kbd">⌘K</kbd> search <kbd class="kbd ml-2">1</kbd>–<kbd class="kbd">{{ VIEWS.length }}</kbd> views <kbd class="kbd ml-2">R</kbd> refresh
          </span>
        </footer>
      </template>
    </main>

    <RoomDrawer :open="!!drawerRoom" :room="drawerRoom" :series="drawerRoom ? (roomSeries[drawerRoom.name] || []) : []" :extras="drawerExtras"
      @close="drawerRoomName = null" @layout="(n) => { drawerRoomName = null; go('layout'); layoutFocus = { name: n }; }" />
    <CommandPalette :open="paletteOpen" :items="paletteItems" @close="paletteOpen = false" />
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  faMicrochip, faFire, faBolt, faTableCells, faArrowTrendUp, faSliders, faRulerCombined, faHouse, faDoorOpen,
  faRotateRight, faClock, faToggleOn,
  faPlugCircleXmark, faClockRotateLeft,
} from '@fortawesome/free-solid-svg-icons';
import AppHeader from './components/AppHeader.vue';
import KpiCard from './components/KpiCard.vue';
import FocusChart from './components/FocusChart.vue';
import AttentionQueue from './components/AttentionQueue.vue';
import RoomsOverview from './components/RoomsOverview.vue';
import StatusPill from './components/StatusPill.vue';
import WasteView from './components/WasteView.vue';
import RoomMatrix from './components/RoomMatrix.vue';
import RoomTimeline from './components/RoomTimeline.vue';
import CpuOverTime from './components/CpuOverTime.vue';
import MigrationTracker from './components/MigrationTracker.vue';
import ControlsView from './components/ControlsView.vue';
import RoomHighlights from './components/RoomHighlights.vue';
import ForecastStrip from './components/ForecastStrip.vue';
import ChangesStrip from './components/ChangesStrip.vue';
import CommandPalette from './components/CommandPalette.vue';
import CpuPanel from './components/CpuPanel.vue';
import ColonyPanel from './components/ColonyPanel.vue';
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
import CreditsPanel from './components/CreditsPanel.vue';
import MineralsPanel from './components/MineralsPanel.vue';
import UpgraderPanel from './components/UpgraderPanel.vue';
import IntentsPanel from './components/IntentsPanel.vue';
import RoomMap from './components/RoomMap.vue';
import WeekCompare from './components/WeekCompare.vue';
import SystemsHighlights from './components/SystemsHighlights.vue';
import ChangeImpact from './components/ChangeImpact.vue';
import RoomValue from './components/RoomValue.vue';
import { roomValue } from './lib/value.js';
import { creditReport, mineralRows } from './lib/credits.js';
import { upgraderTime, spawnBusy } from './lib/activity.js';
import { notifySupported, notifyPermission, askPermission, newCritical, show as showNotification } from './lib/notify.js';
import { isDark } from './lib/theme.js';
import { fmtInt, fmtCompact, fmtDuration, fmtBytes, fmtSigned, fmtTime } from './lib/format.js';
import { buildAlerts, currentEta, etaTrend, msPerTick, trueCpu, creditBurn, limitingFactors, storedEnergy, upgradeStats, upgradeGapAlerts, CREDIT_FLOOR } from './lib/derive.js';
import { roomHealth, worst } from './lib/health.js';
import { wasteReport } from './lib/waste.js';
import { migrationReport } from './lib/migration.js';
import { buildSummary } from './lib/summary.js';
import { suggestions, SETTINGS as STRATEGY_SETTINGS } from './lib/strategy.js';
import { forecasts } from './lib/forecast.js';
import { findUnusual } from './lib/anomaly.js';
import { collectEvents } from './lib/events.js';
import { snapshotOf, loadSeen, saveSeen, changesBetween } from './lib/changes.js';
import { roomWaste } from './lib/waste.js';
import { chartEvents } from './lib/apex.js';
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

// A view, then a section in it (an element id), once the view has drawn.
function goTo(v, section = null) {
  go(v);
  if (!section) return;
  setTimeout(() => document.getElementById(section)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 180);
}
const paletteOpen = ref(false);

// Keys: 1-6 switch views, R refreshes. Not while typing, nor with a modifier
// (browser shortcuts), nor under the room drawer.
function onKey(e) {
  // Search: Cmd/Ctrl+K anywhere, or / when not typing.
  if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) { paletteOpen.value = !paletteOpen.value; e.preventDefault(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
  const t = e.target;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  if (paletteOpen.value) return;
  if (e.key === '/') { paletteOpen.value = true; e.preventDefault(); return; }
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

// Commands sent from the dashboard (api/action), for the chart markers.
const actionLog = ref([]);
async function fetchActions() {
  try { actionLog.value = (await getJson('/api/action?log=1&limit=50')).log || []; } catch { /* markers are extra */ }
}

// This week against the last (/api/history?scope=compare): slow to move, so
// fetched every ten minutes, not every poll.
const compareData = ref(null);
let compareAt = 0;
async function fetchCompare() {
  if (Date.now() - compareAt < 600_000) return;
  try { compareData.value = await getJson('/api/history?scope=compare&days=7'); compareAt = Date.now(); } catch { /* extra */ }
}

// Every change in the last week against what followed (scope=impact).
const impactData = ref(null);
let impactAt = 0;
async function fetchImpacts(force = false) {
  if (!force && Date.now() - impactAt < 300_000) return;
  try { impactData.value = await getJson('/api/history?scope=impact&days=7&hours=6'); impactAt = Date.now(); } catch { /* extra */ }
}

async function refreshAll() {
  refreshing.value = true;
  await fetchStats();
  await Promise.all([fetchHistory(), fetchActions(), fetchCompare(), fetchImpacts()]);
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

function gaugesFor(v) {
  const d = data.value;
  if (!d) return [];
  const owned = ownedRooms.value;
  if (v === 'economy') {
    const e = d.global?.energy?.total;
    const out = [];
    if (e && e.in > 0) {
      out.push({
        label: 'Energy to controllers', value: e.upgrade, max: e.in, display: `${Math.round((e.upgrade / e.in) * 100)}%`,
        caption: `${Math.round(e.upgrade)} of ${Math.round(e.in)} a tick`, status: shareStatus(e.upgrade / e.in, 0.6, 0.45),
      });
    }
    // Rooms with a buffer: almost always all of them, so not a tile; the summary
    // line names any room in deficit or bootstrap.
    if (e && e.in > 0) {
      const share = e.spawn / e.in;
      out.push({
        label: 'Spent on spawning', value: e.spawn, max: e.in, display: `${Math.round(share * 100)}%`,
        caption: `${Math.round(e.spawn)} a tick · lower is better`, status: share <= 0.25 ? 'good' : share <= 0.35 ? 'warning' : 'critical',
      });
    }
    return out;
  }
  if (v === 'systems') {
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
}

// Gauges as tiles: the ratio's figure, its caption, its state and a bar.
const gaugeTilesFor = (v) => gaugesFor(v).map((g) => ({
  label: g.label, value: g.display, sub: g.caption, status: g.status,
  meter: { value: g.value, max: g.max, status: g.status }, gauge: true,
}));

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// Rooms' headline numbers: how many are healthy, what they bank and which
// way, how many RCL8 rooms upgrade at the cap, how many can spawn.
const roomsTiles = computed(() => {
  const owned = ownedRooms.value;
  if (!owned.length) return [];
  const n = owned.length;
  const healthy = owned.filter((r) => roomHealth(r).level === 'good').length;
  const firstIssue = owned.map((r) => ({ r, h: roomHealth(r) })).find((x) => x.h.level !== 'good');
  const bank = owned.reduce((s, r) => s + storedEnergy(r), 0);
  const deltas = owned.map((r) => {
    const sr = roomSeries.value[r.name];
    if (!sr || sr.length < 2) return null;
    const val = (p) => (p.storage_energy || 0) + (p.terminal_energy || 0);
    return val(sr.at(-1)) - val(sr[0]);
  }).filter((x) => x !== null);
  const falling = deltas.filter((x) => x < 0).length;
  const net = deltas.reduce((s, x) => s + x, 0);
  const rcl8 = owned.filter((r) => r.rcl >= 8);
  // The rate each holds over the last few points (one frame reads 0 while an
  // upgrader is replaced); within 1 of the cap counts as at it.
  const held = (r) => upgradeStats(r, roomSeries.value[r.name]).recent;
  const atCap = rcl8.filter((r) => held(r) >= 14).length;
  const under = rcl8.filter((r) => held(r) < 14).sort((a, b) => held(a) - held(b));
  const ready = owned.filter((r) => r.energyCapacity && r.energy / r.energyCapacity >= 0.7).length;
  const low = owned.filter((r) => r.energyCapacity && r.energy / r.energyCapacity < 0.7).sort((a, b) => a.energy / a.energyCapacity - b.energy / b.energyCapacity);
  const capShare = rcl8.length ? atCap / rcl8.length : 1;
  const healthStatus = healthy === n ? 'good' : roomsStatus.value;
  const capStatus = capShare >= 0.8 ? 'good' : capShare >= 0.5 ? 'warning' : 'critical';
  const readyStatus = ready >= n - 1 ? 'good' : ready >= n - 3 ? 'warning' : 'critical';
  return [
    {
      gauge: true, label: 'Healthy', status: healthStatus, value: `${healthy} / ${n}`,
      sub: firstIssue ? `${firstIssue.r.name}: ${firstIssue.h.reasons[0].text}` : 'nothing flagged',
      meter: { value: healthy, max: n, status: healthStatus },
    },
    {
      label: 'Banked', status: falling > n / 2 ? 'warning' : 'neutral', value: fmtCompact(bank),
      sub: `${fmtSigned(net)} over ${range.value} · ${plural(falling, 'room')} falling`,
    },
    {
      gauge: true, label: 'Upgrading at the cap', status: capStatus, value: `${atCap} / ${rcl8.length}`,
      sub: under.length ? `lowest: ${under.slice(0, 3).map((r) => `${r.name} ${held(r).toFixed(0)}`).join(', ')}` : 'every RCL8 room at 15',
      meter: { value: atCap, max: Math.max(1, rcl8.length), status: capStatus },
    },
    {
      gauge: true, label: 'Spawns ready', status: readyStatus, value: `${ready} / ${n}`,
      sub: low.length ? `lowest: ${low.slice(0, 3).map((r) => `${r.name} ${Math.round((r.energy / r.energyCapacity) * 100)}%`).join(', ')}` : 'every room 70% or more',
      meter: { value: ready, max: n, status: readyStatus },
    },
  ];
});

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
      gauge: true, label: `To GCL ${(g.level || 0) + 1}`, status: 'neutral',
      value: `${g.progressTotal ? ((g.progress / g.progressTotal) * 100).toFixed(1) : 0}%`,
      sub: eta?.msLeft ? `${fmtDuration(eta.msLeft)} to go` : `${fmtCompact(g.progress || 0)} of ${fmtCompact(g.progressTotal || 0)}`,
      meter: { value: g.progress || 0, max: g.progressTotal || 1, status: 'neutral' },
    },
    {
      label: 'GCL an hour', status: 'neutral',
      value: eta?.perHour ? fmtCompact(eta.perHour) : '—', sub: 'controller progress, recent rate',
    },
    {
      gauge: true, label: 'Upgraders boosted', status: boostStatus,
      value: `${Math.round(share * 100)}%`, sub: `${boosted} of ${work} WORK`,
      meter: { value: boosted, max: Math.max(1, work), status: boostStatus, markers: [{ at: work * 0.5, label: 'half boosted' }] },
    },
    ...(chem ? [{
      gauge: true, label: 'Boost stock', status: stockStatus,
      value: fmtCompact(stock), sub: `of ${fmtCompact(target)} · GH2O ${fmtCompact(chem.stock?.GH2O || 0)}`,
      meter: { value: stock, max: target, status: stockStatus },
    }] : []),
  ];
});

// Each detail view's answer, in a sentence.
function summaryFor(v) {
  const d = data.value;
  if (!d) return null;
  if (v === 'rooms') {
    const flagged = ownedRooms.value.map((r) => ({ r, h: roomHealth(r) })).filter((x) => x.h.level !== 'good');
    return {
      status: roomsStatus.value,
      headline: flagged.length ? `${plural(flagged.length, 'room')} of ${ownedRooms.value.length} to look at` : `All ${ownedRooms.value.length} rooms healthy`,
      detail: flagged.map((x) => `${x.r.name}: ${x.h.reasons[0].text}`).join(' · '),
      tiles: roomsTiles.value,
    };
  }
  if (v === 'layout') {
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
  if (v === 'growth') {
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
  if (v === 'economy') {
    const e = energyTotal.value;
    const shortRooms = ownedRooms.value.filter((r) => r.policy === 'deficit' || r.policy === 'bootstrap').map((r) => r.name);
    const short = shortRooms.length;
    return {
      status: energyStatus.value,
      headline: e && e.in > 0
        ? `Stores ${(e.banked || 0) >= 0 ? 'gaining' : 'drawing down'} ${Math.abs(e.banked || 0).toFixed(0)} a tick; ${Math.round((e.upgrade / e.in) * 100)}% of income reaches controllers`
        : 'No energy flow reported yet',
      detail: [
        // Where the buffer tile was: the rooms short of one, by name.
        short ? `${shortRooms.join(', ')} in deficit or bootstrap` : 'every room has a buffer',
        underCap.value ? `${plural(underCap.value, 'RCL8 room')} held under the 15 cap` : null,
        waste.value.energy.lost ? `${waste.value.energy.lost.toFixed(0)} a tick lost (see Waste)` : null,
        creditInfo.value?.top ? `credits: most spent on ${creditInfo.value.top.label.toLowerCase()} (${Math.round(creditInfo.value.top.share * 100)}%)` : null,
      ].filter(Boolean).join(' · '),
      tiles: gaugeTilesFor(v),
    };
  }
  if (v === 'systems') {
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
      tiles: gaugeTilesFor(v),
    };
  }
  if (v === 'waste') {
    const w = waste.value;
    const top = w.energy.items.find((i) => i.kind === 'lost' && i.perTick > 0);
    return {
      status: wasteStatus.value,
      headline: `Losing ${w.energy.lost.toFixed(0)} energy a tick${w.energy.potential ? ` (${Math.round((w.energy.lost / w.energy.potential) * 100)}%)` : ''} and ${w.cpu.lost.toFixed(2)} CPU`,
      detail: top ? `biggest: ${top.label.toLowerCase()} ${top.perTick.toFixed(1)}/t${top.rooms?.length ? `, most in ${top.rooms.join(', ')}` : ''}` : '',
    };
  }
  if (v === 'controls') {
    const a = advice.value;
    const changed = (d.global?.strategy?.changed || []).length;
    return {
      status: tabStatus.value.controls.level,
      headline: !d.global?.strategy ? 'Settings not reported yet' : a.length ? `${plural(a.length, 'setting change')} suggested` : 'The settings fit the colony',
      detail: a.length ? `${a[0].title}: ${a[0].why}` : changed ? `${plural(changed, 'setting')} off the default` : 'every setting at its default',
    };
  }
  return null;
}
const summary = computed(() => summaryFor(view.value));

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
    { id: 'sec-credits', label: 'Credits', status: creditsMeter.value.status },
    { id: 'sec-minerals', label: 'Minerals', status: mineralList.value.some((m) => m.level === 'warning') ? 'warning' : undefined },
    { id: 'sec-policy', label: 'Room policy' },
    { id: 'sec-buffers', label: 'Buffers' },
    { id: 'sec-remote', label: 'Remote mining' },
    { id: 'sec-colony', label: 'Colony over time' },
  ],
  systems: [
    { id: 'sec-sysover', label: 'Overview' },
    { id: 'sec-cpu', label: 'CPU', status: cpuMeter.value.status },
    { id: 'sec-cpumap', label: 'CPU over time' },
    { id: 'sec-intents', label: 'Intents and logic' },
    { id: 'sec-memory', label: 'Memory' },
  ],
  layout: [
    { id: 'sec-mig', label: 'Migration', status: tabStatus.value.layout.level },
    { id: 'sec-left', label: 'Left to move' },
    { id: 'sec-migtime', label: 'Over time' },
    { id: 'sec-map', label: 'Room map' },
  ],
  rooms: [
    { id: 'sec-highlights', label: 'Highlights' },
    { id: 'sec-worldmap', label: 'Map' },
    { id: 'sec-upgraders', label: 'Spawns and upgraders' },
    { id: 'sec-value', label: 'Value per room' },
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
    credits: creditInfo.value ? `net ${fmtSigned(creditInfo.value.netDay ?? creditInfo.value.net)}${creditInfo.value.ticksADay ? '/day' : '/t'}${creditInfo.value.top ? `, most on ${creditInfo.value.top.short}` : ''}` : 'not reported yet',
    minerals: mineralList.value.length ? `${mineralList.value.filter((m) => m.miners > 0).length} of ${mineralList.value.length} mined${mineralList.value.some((m) => m.level === 'warning') ? `, ${mineralList.value.filter((m) => m.level === 'warning').length} not working` : ''}` : '',
    value: (() => {
      const v = roomValue(rooms.value, roomSeries.value, data.value?.global?.energy?.rooms || {});
      const low = v.rows.filter((r) => r.level === 'warning');
      return v.colony.perCpu ? `${v.colony.perCpu.toFixed(1)} upgrading per CPU${low.length ? `; low: ${low.map((r) => r.name).join(', ')}` : ''}` : '';
    })(),
    upgraders: upgraderWorst.value ? `least upgrading: ${upgraderWorst.value.name} ${Math.round(upgraderWorst.value.t.upgradeShare * 100)}%` : '',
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
    const top = creditInfo.value?.top;
    const perDay = `${fmtCompact(-burn.perDay)}/day spent${top ? `, most on ${top.short}` : ''}`;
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
// The layout view's empire-wide pause, shown in the Migration header.
const layoutViewRef = ref(null);

const ALERT_ORDER = { critical: 0, warning: 1, info: 2 };
const alerts = computed(() => [
  ...buildAlerts({ data: data.value ? { ...data.value, rooms: rooms.value } : null, history: history.value }),
  ...migration.value.alerts,
  ...upgradeGapAlerts(ownedRooms.value, roomSeries.value),
].sort((a, b) => ALERT_ORDER[a.level] - ALERT_ORDER[b.level]));
// ── Areas ──────────────────────────────────────────────────────────────────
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

// ── Overview: the verdict, four decision metrics, the chart, the queue ────
const focusKey = usePref('overview.focus', 'gcl');
const periodLabel = computed(() => (range.value === 'all' ? 'over all history' : `over ${range.value}`));

// The change over the range: the mean of the last tenth of the points
// against the first tenth, so one noisy sample does not set the direction.
function rangeDelta(values, { higherIsBetter = true, fmt = fmtCompact, epsilon = 0 } = {}) {
  const v = values.filter(Number.isFinite);
  if (v.length < 4) return null;
  const k = Math.max(2, Math.round(v.length / 10));
  const mean = (a) => a.reduce((n, x) => n + x, 0) / a.length;
  const d = mean(v.slice(-k)) - mean(v.slice(0, k));
  const flat = Math.abs(d) <= epsilon;
  return {
    text: fmtSigned(flat ? 0 : d, fmt),
    direction: flat ? 'flat' : d > 0 ? 'up' : 'down',
    good: flat ? null : (d > 0) === higherIsBetter,
    period: periodLabel.value,
  };
}

const gclSeries = computed(() => etaTrend(history.value.filter((r) => r.gcl_progress_total > 0),
  { progress: 'gcl_progress', total: 'gcl_progress_total', level: 'gcl_level' }).perHour);
const cpuSeries = computed(() => {
  const h = history.value;
  // The bot's own 100-tick average where it reports one: a single sample is noisy.
  const avg = h.some((r) => Number.isFinite(r.metrics?.cpuAvg));
  return h.map((r) => [Number(r.ts), Number(avg ? r.metrics?.cpuAvg : r.cpu_used)]);
});
const energySeries = computed(() => history.value.map((r) => [Number(r.ts), Number(r.metrics?.energy_banked ?? NaN)]));
const creditSeries = computed(() => history.value.map((r) => [Number(r.ts), Number(r.credits)]));
const valuesOf = (pairs) => pairs.map(([, v]) => v);

const creditRunway = computed(() => {
  const burn = creditBurn(history.value);
  const days = burn?.daysToFloor;
  if (days === null || days === undefined) return { ...creditsMeter.value, display: 'no burn' };
  return {
    value: Math.min(days, 30), max: 30, status: creditsMeter.value.status, display: `${days < 10 ? days.toFixed(1) : Math.round(days)}d`,
    markers: [{ at: 3, label: '3 days: Act' }, { at: 7, label: '7 days: Watch' }],
  };
});

const kpis = computed(() => {
  const d = data.value;
  if (!d) return [];
  const g = d.global?.gcl || {};
  const level = g.level || 0;
  const eta = gclEta.value;
  const e = energyTotal.value;
  const gclRateDown = (d.global?.watchdog || []).some((f) => f.code === 'gcl-rate');
  const pct = g.progressTotal ? (g.progress / g.progressTotal) * 100 : 0;
  return [
    {
      key: 'gcl', label: 'GCL progress', to: 'growth', toLabel: 'Growth',
      value: eta?.perHour ? fmtCompact(eta.perHour) : '—', unit: 'an hour',
      sub: eta?.msLeft ? `GCL ${level + 1} in ${fmtDuration(eta.msLeft)} · ${pct.toFixed(1)}% there` : `GCL ${level} · ${pct.toFixed(1)}% to ${level + 1}`,
      status: gclRateDown ? 'warning' : 'neutral',
      delta: rangeDelta(valuesOf(gclSeries.value), { higherIsBetter: true }),
      meter: gclMeter.value,
    },
    {
      key: 'cpu', label: 'CPU', to: 'systems', toLabel: 'Systems',
      value: avgCpu.value.toFixed(1), unit: `of ${cpuLimit.value}`,
      sub: `target ${cpuTarget.value} · bucket ${fmtCompact(d.cpu?.bucket || 0)}`,
      status: worst(cpuMeter.value.status, bucketMeter.value.status),
      delta: rangeDelta(valuesOf(cpuSeries.value), { higherIsBetter: false, fmt: (n) => n.toFixed(1), epsilon: 0.05 }),
      meter: cpuMeter.value,
    },
    {
      key: 'energy', label: 'Energy banked', to: 'economy', toLabel: 'Economy',
      value: e ? fmtSigned(e.banked || 0, (n) => n.toFixed(0)) : '—', unit: 'a tick',
      sub: [
        e && e.in > 0 ? `${Math.round((e.upgrade / e.in) * 100)}% of income to controllers` : 'no energy flow reported',
        underCap.value ? `${underCap.value} under cap` : null,
      ].filter(Boolean).join(' · '),
      status: energyStatus.value,
      delta: rangeDelta(valuesOf(energySeries.value), { higherIsBetter: true, fmt: (n) => n.toFixed(0), epsilon: 0.5 }),
      // The share of income that reaches controllers, 60% ticked.
      meter: e && e.in > 0 ? { value: e.upgrade, max: e.in, status: energyStatus.value, markers: [{ at: e.in * 0.6, label: '60% to controllers' }] } : null,
    },
    {
      key: 'credits', label: 'Credits', to: 'economy', toLabel: 'Economy',
      value: fmtCompact(d.global?.credits || 0), unit: '',
      sub: marketSub.value,
      status: creditsMeter.value.status,
      delta: rangeDelta(valuesOf(creditSeries.value), { higherIsBetter: true }),
      // Runway: days until the 1M reserve at the present burn, on a 30-day arc.
      meter: creditRunway.value,
    },
  ];
});

// What the focal chart can show: the same four, each with the lines that
// decide something.
const focusMetrics = computed(() => {
  const g = data.value?.cpu?.gates || {};
  return [
    {
      key: 'gcl', label: 'GCL', title: 'GCL progress an hour', note: 'rolling rate',
      data: gclSeries.value, format: (v) => `${fmtCompact(v)}/h`, axis: (v) => fmtCompact(v),
    },
    {
      key: 'cpu', label: 'CPU', title: 'CPU a tick', note: 'the bot\'s 100-tick average',
      data: cpuSeries.value, format: (v) => Number(v).toFixed(2), axis: (v) => Number(v).toFixed(0),
      lines: [
        { y: cpuTarget.value, label: `target ${cpuTarget.value}: remote spawning stops above` },
        { y: cpuLimit.value, label: `limit ${cpuLimit.value}`, tone: 'critical' },
        ...(g.pixels && g.pixels !== cpuTarget.value ? [{ y: g.pixels, label: `pixels stop above ${g.pixels}` }] : []),
      ],
    },
    {
      key: 'energy', label: 'Energy', title: 'Energy banked a tick', note: 'income less spending',
      data: energySeries.value, format: (v) => `${fmtSigned(v, (n) => n.toFixed(1))}/t`, axis: (v) => Number(v).toFixed(0),
      lines: [{ y: 0, label: 'break-even' }],
    },
    {
      key: 'credits', label: 'Credits', title: 'Credits', note: 'market balance, changing trade by trade', step: true,
      data: creditSeries.value, format: (v) => fmtInt(v), axis: (v) => fmtCompact(v),
      lines: [{ y: CREDIT_FLOOR, label: '1M reserve: mineral buying stops below', tone: 'critical' }],
    },
  ];
});

// The action queue: alerts, forecasts close enough to act on, and the
// setting changes suggested. Worst first; a forecast that repeats an alert
// is dropped.
const VIEW_NAME = Object.fromEntries(VIEWS.map((v) => [v.key, v.label]));
const queueItems = computed(() => {
  const out = [];
  const seen = new Set();
  const add = (item) => {
    const k = item.title.toLowerCase();
    if (seen.has(k)) return;
    seen.add(k);
    out.push(item);
  };
  const actionFor = (room, view) => (room ? 'Open room' : view ? `Open ${VIEW_NAME[view] || view}` : null);
  alerts.value.forEach((a, i) => add({
    id: `alert-${i}-${a.title}`, level: a.level, title: a.title, detail: a.detail,
    room: a.room, view: a.view, action: actionFor(a.room, a.view),
  }));
  for (const f of forecastList.value) {
    if (f.status !== 'critical' && f.status !== 'warning') continue;
    add({ id: `fc-${f.key}`, level: f.status, title: f.label, detail: f.detail, when: `in ${fmtDuration(f.inMs)}`, room: f.room, view: f.area, action: actionFor(f.room, f.area) });
  }
  for (const a of advice.value) {
    add({ id: `adv-${a.id}`, level: a.level === 'info' ? 'info' : a.level, title: a.title, detail: a.why, view: 'controls', action: 'Review' });
  }
  return out.sort((x, y) => ALERT_ORDER[x.level] - ALERT_ORDER[y.level]);
});
function actOn(item) {
  if (item.room) openRoom(item.room);
  else if (item.view) go(item.view);
}

// The sentence at the top of the Overview.
const verdict = computed(() => {
  const act = queueItems.value.filter((i) => i.level === 'critical').length;
  const watch = queueItems.value.filter((i) => i.level === 'warning').length;
  const n = act + watch;
  const owned = ownedRooms.value.length;
  return {
    level: act ? 'critical' : watch ? 'warning' : 'good',
    headline: n ? `${n} thing${n === 1 ? '' : 's'} need${n === 1 ? 's' : ''} you` : 'All clear',
    detail: [
      `${owned - roomsFlagged.value} of ${owned} rooms healthy`,
      `CPU ${avgCpu.value.toFixed(1)}, target ${cpuTarget.value}`,
      gclEta.value?.msLeft ? `GCL ${(data.value?.global?.gcl?.level || 0) + 1} in ${fmtDuration(gclEta.value.msLeft)}` : null,
    ].filter(Boolean).join(' · '),
  };
});

// One-line summaries for the folded context sections.
const limitSummary = computed(() => {
  const top = factors.value[0];
  return top && top.stake >= 1 ? `${top.title} (~${Math.round(top.stake)} a tick)` : 'nothing limiting';
});
const forecastSummary = computed(() => {
  const f = forecastList.value[0];
  return f ? `${f.label} in ${fmtDuration(f.inMs)}${forecastList.value.length > 1 ? ` · ${forecastList.value.length - 1} more` : ''}` : 'nothing forecast';
});
const changesSummary = computed(() => [
  changeList.value.length ? `${changeList.value.length} since you last looked` : null,
  unusualList.value.length ? `${unusualList.value.length} unusual now` : null,
].filter(Boolean).join(' · '));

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


// ── Insight: forecasts, unusual movements, what happened, what changed ────
const forecastList = computed(() => (data.value
  ? forecasts({ data: { ...data.value, rooms: rooms.value }, history: history.value, roomSeries: roomSeries.value, migration: migration.value, now: now.value })
  : []));
const unusualList = computed(() => findUnusual({ history: history.value, roomSeries: roomSeries.value, rooms: rooms.value }));
const roomFlags = computed(() => {
  const out = {};
  for (const u of unusualList.value) {
    if (u.room && !out[u.room]) out[u.room] = { text: u.text, short: u.text.replace(`${u.room} `, ''), bad: u.bad };
  }
  return out;
});

// What happened in the range, marked on every time chart (lib/apex.js).
const events = computed(() => collectEvents({
  data: data.value, history: history.value, roomSeries: roomSeries.value, actions: actionLog.value,
  since: history.value.length ? Number(history.value[0].ts) : 0,
}));
watch(events, (e) => { chartEvents.value = e; }, { immediate: true });

// Since you last looked: a snapshot saved when the page is left, compared
// with now when it is back. "Mark as seen" saves one now.
const seenPrev = ref(loadSeen());
const currentSnap = computed(() => (data.value ? snapshotOf({
  tick: data.value.tick || 0,
  alerts: alerts.value,
  rooms: ownedRooms.value,
  levels: Object.fromEntries(ownedRooms.value.map((r) => [r.name, roomHealth(r).level])),
  gcl: { level: data.value.global?.gcl?.level || 0, perHour: gclEta.value?.perHour || null },
  settings: data.value.global?.strategy?.values || null,
  migration: migration.value,
  unusual: unusualList.value,
}) : null));
const changeList = computed(() => changesBetween(seenPrev.value?.snap, currentSnap.value));
function markSeen() {
  if (!currentSnap.value) return;
  saveSeen(currentSnap.value);
  seenPrev.value = loadSeen();
}
let visibleSince = Date.now();
function onVisibility() {
  if (document.visibilityState === 'visible') { visibleSince = Date.now(); return; }
  // Leaving after a real look: what is on screen now counts as seen.
  if (Date.now() - visibleSince >= 30_000 && currentSnap.value) saveSeen(currentSnap.value);
}
document.addEventListener('visibilitychange', onVisibility);
window.addEventListener('pagehide', onVisibility);
// The first visit has nothing to compare with: start from now.
watch(currentSnap, (snap) => { if (snap && !seenPrev.value) { saveSeen(snap); seenPrev.value = { ts: Date.now(), snap, first: true }; } });

// ── Every area, for the tab previews ──────────────────────────────────────
// Sum of a field across rooms, bucket by bucket: only buckets every room
// reports, or a field recorded from some date on sums part of the empire.
function roomsSum(field) {
  const by = new Map();
  for (const name of ownedRooms.value.map((r) => r.name)) {
    for (const p of roomSeries.value[name] || []) {
      const k = Number(p.bucket ?? p.ts);
      const v = typeof field === 'function' ? field(p) : (p[field] === null || p[field] === undefined ? NaN : Number(p[field]));
      if (!Number.isFinite(v)) continue;
      const e = by.get(k) || { v: 0, n: 0 };
      e.v += v;
      e.n += 1;
      by.set(k, e);
    }
  }
  const most = Math.max(0, ...[...by.values()].map((e) => e.n));
  return [...by.entries()].filter(([, e]) => e.n === most).sort((a, b) => a[0] - b[0]).map(([, e]) => e.v);
}

const areaCards = computed(() => {
  const d = data.value;
  if (!d) return [];
  const sum = (v) => summaryFor(v) || { headline: '', detail: '' };
  const h = history.value;
  const e = energyTotal.value;
  const w = waste.value;
  const m = migration.value;
  const owned = ownedRooms.value;
  const flagged = owned.map((r) => ({ r, h: roomHealth(r) })).filter((x) => x.h.level !== 'good');
  const bankNow = owned.reduce((n, r) => n + storedEnergy(r), 0);
  const bankSeries = roomsSum((p) => (p.storage_energy || 0) + (p.terminal_energy || 0));
  const work = owned.reduce((n, r) => n + (r.upgradeWork || 0), 0);
  const boosted = owned.reduce((n, r) => n + (r.boostedWork || 0), 0);
  const boostsLever = factors.value.find((f) => f.key === 'boosts');
  const topRole = Object.entries(d.roles || {}).sort((a, b) => (b[1].cpu || 0) - (a[1].cpu || 0))[0];
  const topLeak = w.energy.items.find((i) => i.kind === 'lost' && i.perTick > 0);
  const stalled = m.rooms.filter((r) => r.stalled);
  const active = m.rooms.filter((r) => r.active);
  const gEta = etaTrend(h.filter((r) => r.gcl_progress_total > 0), { progress: 'gcl_progress', total: 'gcl_progress_total', level: 'gcl_level' });
  return [
    {
      key: 'rooms', label: 'Rooms', status: roomsStatus.value, headline: sum('rooms').headline,
      stats: [
        { label: 'Owned', value: `${owned.length} / ${d.global?.gcl?.level || '—'}` },
        { label: 'To look at', value: String(flagged.length) },
        { label: 'Banked', value: fmtCompact(bankNow) },
        { label: 'Over range', value: bankSeries.length > 1 ? fmtSigned(bankSeries.at(-1) - bankSeries[0]) : '—' },
      ],
      issue: flagged.length ? { text: `${flagged[0].r.name}: ${flagged[0].h.reasons[0].text}`, section: 'sec-matrix' } : null,
    },
    {
      key: 'growth', label: 'Growth', status: tabStatus.value.growth.level, headline: sum('growth').headline,
      stats: [
        { label: 'GCL an hour', value: gclEta.value?.perHour ? fmtCompact(gclEta.value.perHour) : '—' },
        { label: 'Boosted', value: work ? `${Math.round((boosted / work) * 100)}%` : '—' },
        { label: 'Boost stock', value: d.global?.chem ? fmtCompact((d.global.chem.stock?.GH2O || 0) + (d.global.chem.stock?.GH || 0)) : '—' },
        { label: 'Upgrading', value: e ? `${e.upgrade.toFixed(0)}/t` : '—' },
      ],
      issue: boostsLever && boostsLever.stake >= 1 ? { text: boostsLever.title.replace(/^Boosts:\s*/, 'Boosts: '), section: 'sec-chem' } : null,
    },
    {
      key: 'economy', label: 'Economy', status: tabStatus.value.economy.level, headline: sum('economy').headline,
      stats: [
        { label: 'Income', value: e ? `${e.in.toFixed(0)}/t` : '—' },
        { label: 'To controllers', value: e && e.in ? `${Math.round((e.upgrade / e.in) * 100)}%` : '—' },
        { label: 'Banked', value: e ? `${fmtSigned(e.banked || 0, (n) => n.toFixed(0))}/t` : '—' },
        { label: 'Credits', value: fmtCompact(d.global?.credits || 0) },
      ],
      issue: underCap.value ? { text: `${plural(underCap.value, 'RCL8 room')} held under the 15 cap`, section: 'sec-energy' } : null,
    },
    {
      key: 'waste', label: 'Waste', status: wasteStatus.value, headline: sum('waste').headline,
      stats: [
        { label: 'Energy lost', value: `${w.energy.lost.toFixed(0)}/t` },
        { label: 'Share', value: w.energy.potential ? `${Math.round((w.energy.lost / w.energy.potential) * 100)}%` : '—' },
        { label: 'CPU lost', value: w.cpu.lost.toFixed(2) },
        { label: 'CPU overhead', value: w.cpu.overhead.toFixed(1) },
      ],
      issue: topLeak ? { text: `${topLeak.label}: ${topLeak.perTick.toFixed(1)}/t${topLeak.rooms?.length ? ` (${topLeak.rooms[0]})` : ''}`, section: null } : null,
    },
    {
      key: 'systems', label: 'Systems', status: tabStatus.value.systems.level, headline: sum('systems').headline,
      stats: [
        { label: 'CPU', value: `${avgCpu.value.toFixed(1)} / ${cpuLimit.value}` },
        { label: 'Bucket', value: fmtCompact(d.cpu?.bucket || 0) },
        { label: 'Per creep', value: (d.cpuPerCreep || 0).toFixed(3) },
        { label: 'Creeps', value: fmtInt(d.totals?.creeps || 0) },
      ],
      issue: topRole ? { text: `${topRole[0]} costs the most: ${(topRole[1].cpu || 0).toFixed(1)} CPU for ${topRole[1].count}`, section: 'sec-cpumap' } : null,
    },
    {
      key: 'layout', label: 'Layout', status: tabStatus.value.layout.level, headline: sum('layout').headline,
      stats: [
        { label: 'Done', value: `${m.totals.done} / ${m.totals.rooms}` },
        { label: 'Rebuilding', value: String(active.length) },
        { label: 'Structures left', value: fmtCompact(m.totals.structuresLeft) },
        { label: 'Energy left', value: fmtCompact(m.totals.energyLeft) },
      ],
      issue: stalled.length ? { text: `${stalled[0].name} rebuild stalled`, section: 'sec-mig' }
        : m.next && !active.length ? { text: `next: ${m.next.name}, ${fmtCompact(m.next.moveEnergy || 0)} energy`, section: 'sec-mig' } : null,
    },
    {
      key: 'controls', label: 'Controls', status: tabStatus.value.controls.level, headline: sum('controls').headline,
      stats: [
        { label: 'Suggested', value: String(advice.value.length) },
        { label: 'Off default', value: String((d.global?.strategy?.changed || []).length) },
        { label: 'Preset', value: d.global?.strategy?.preset || '—' },
        { label: 'Last change', value: d.global?.strategy?.last || '—' },
      ],
      issue: advice.value.length ? { text: `${advice.value[0].title}: ${advice.value[0].why}`, section: null } : null,
    },
  ];
});

// The tab previews: each area's verdict and numbers, and the Overview's.
const previews = computed(() => {
  const out = Object.fromEntries(areaCards.value.map((c) => [c.key, {
    status: c.status === 'neutral' ? 'good' : c.status, headline: c.headline,
    detail: c.issue?.text || summaryFor(c.key)?.detail || '', stats: c.stats,
  }]));
  const al = alerts.value.filter((a) => a.level !== 'info');
  out.overview = {
    status: tabStatus.value.overview.level,
    headline: al.length ? `${plural(al.length, 'thing')} need${al.length === 1 ? 's' : ''} you` : 'All clear',
    detail: al.slice(0, 3).map((a) => a.title).join(' · '),
    stats: forecastList.value.slice(0, 2).map((f) => ({ label: f.label, value: `in ${fmtDuration(f.inMs)}` })),
  };
  return out;
});

// ── Search: every view, section, room, setting and action ─────────────────
const SECTION_LABELS = {
  'sec-highlights': ['rooms', 'Room highlights'], 'sec-worldmap': ['rooms', 'Map of the rooms'], 'sec-upgraders': ['rooms', 'Spawns and upgraders'], 'sec-value': ['rooms', 'Value per room'], 'sec-impact': ['controls', 'Did it help?'],
  'sec-credits': ['economy', 'Where the credits go'], 'sec-minerals': ['economy', 'Minerals'],
  'sec-sysover': ['systems', 'Systems overview'], 'sec-intents': ['systems', 'Intents and logic by role'], 'sec-matrix': ['rooms', 'Room health matrix'], 'sec-timeline': ['rooms', 'Rooms over time'], 'sec-table': ['rooms', 'Every room (table)'],
  'sec-gcl': ['growth', 'GCL push'], 'sec-chem': ['growth', 'Boost chemistry'], 'sec-power': ['growth', 'Power'], 'sec-colonies': ['growth', 'Colonisation'],
  'sec-energy': ['economy', 'Where the energy goes'], 'sec-policy': ['economy', 'Room policy'], 'sec-buffers': ['economy', 'Buffers'],
  'sec-remote': ['economy', 'Remote mining'], 'sec-colony': ['economy', 'Colony over time'],
  'sec-cpu': ['systems', 'CPU'], 'sec-cpumap': ['systems', 'Where CPU went, over time'], 'sec-memory': ['systems', 'Memory'],
  'sec-mig': ['layout', 'Migration'], 'sec-left': ['layout', 'What is left to move'], 'sec-migtime': ['layout', 'Migration over time'], 'sec-map': ['layout', 'Room map'],
};
const paletteItems = computed(() => {
  const items = [];
  const VIEW_ICON = { overview: faHouse, rooms: faTableCells, growth: faArrowTrendUp, economy: faBolt, waste: faFire, systems: faMicrochip, controls: faSliders, layout: faRulerCombined };
  VIEWS.forEach((v, i) => items.push({
    id: `view-${v.key}`, kind: 'view', label: v.label, sub: previews.value[v.key]?.headline || v.blurb, icon: VIEW_ICON[v.key] || faHouse,
    status: tabStatus.value[v.key]?.level, keywords: `${v.title} key ${i + 1}`, top: true, run: () => go(v.key),
  }));
  for (const [id, [v, label]] of Object.entries(SECTION_LABELS)) {
    items.push({ id: `sec-${id}`, kind: 'section', label, sub: VIEWS.find((x) => x.key === v)?.label, icon: faDoorOpen, run: () => goTo(v, id) });
  }
  for (const r of rooms.value) {
    const hlth = r.owned ? roomHealth(r) : null;
    items.push({
      id: `room-${r.name}`, kind: 'room', label: r.name, icon: faTableCells, status: hlth?.level,
      sub: r.owned ? `RCL ${r.rcl} · ${hlth.reasons[0]?.text || 'healthy'}` : 'remote or scouted room',
      keywords: `${r.policy || ''} ${r.gclFocus ? 'gcl focus' : ''}`, top: hlth && hlth.level !== 'good', run: () => openRoom(r.name),
    });
    if (r.owned && r.layout) items.push({ id: `plan-${r.name}`, kind: 'plan', label: `${r.name} plan and map`, icon: faRulerCombined, keywords: 'layout rebuild migration', run: () => { go('layout'); layoutFocus.value = { name: r.name }; } });
  }
  for (const st of STRATEGY_SETTINGS) {
    items.push({ id: `set-${st.key}`, kind: 'setting', label: st.label, sub: st.about, icon: faToggleOn, keywords: `${st.key} strategy control`, run: () => goTo('controls', `set-${st.key}`) });
  }
  items.push(
    { id: 'act-refresh', kind: 'action', label: 'Refresh now', icon: faRotateRight, keywords: 'reload update', run: refreshAll },
    { id: 'act-seen', kind: 'action', label: 'Mark changes as seen', icon: faClock, keywords: 'since last looked', run: markSeen },
    ...RANGES.map((r) => ({ id: `range-${r.key}`, kind: 'range', label: `Range: ${r.label}`, icon: faClock, keywords: 'time history', run: () => { range.value = r.key; } })),
  );
  for (const a of advice.value) items.push({ id: `adv-${a.id}`, kind: 'suggestion', label: a.title, sub: a.why, icon: faSliders, status: a.level === 'info' ? null : a.level, top: true, run: () => go('controls') });
  return items;
});

// ── Credits, minerals, upgrader time (bot ECO-45) ─────────────────────────
const creditInfo = computed(() => creditReport(data.value?.global?.creditFlow || null, tickMs.value));
const mineralList = computed(() => mineralRows(rooms.value, data.value?.global?.creditFlow || null));
const upgraderWorst = computed(() => ownedRooms.value
  .map((r) => ({ name: r.name, t: upgraderTime(r, roomSeries.value[r.name]) }))
  .filter((x) => x.t && x.t.upgradeShare !== null)
  .sort((a, b) => a.t.upgradeShare - b.t.upgradeShare)[0] || null);

// ── Notifications: an alert that turns to Act, while the tab is elsewhere ─
const notifyOn = usePref('notify', false);
const permission = ref(notifyPermission());
const notifyState = computed(() => {
  if (!notifySupported()) return 'unsupported';
  if (permission.value === 'denied') return 'blocked';
  return notifyOn.value && permission.value === 'granted' ? 'on' : 'off';
});
async function toggleNotify() {
  if (notifyState.value === 'on') { notifyOn.value = false; return; }
  permission.value = await askPermission();
  if (permission.value !== 'granted') return;
  notifyOn.value = true;
  // What is on screen now is not news: only what turns to Act from here.
  newCritical(alerts.value);
}
watch(alerts, (list) => {
  if (notifyState.value !== 'on' || !data.value) return;
  const fresh = newCritical(list);
  for (const a of fresh.slice(0, 3)) {
    showNotification(a, (x) => { if (x.room) openRoom(x.room); else if (x.view) go(x.view); else go('overview'); });
  }
});

// ── The room drawer's full picture ────────────────────────────────────────
const drawerExtras = computed(() => {
  const r = drawerRoom.value;
  if (!r || !r.owned) return null;
  const h = roomHealth(r);
  return {
    level: h.level,
    reasons: h.reasons.map((x) => x.text),
    alerts: alerts.value.filter((a) => a.room === r.name),
    forecasts: forecastList.value.filter((f) => f.room === r.name),
    unusual: unusualList.value.filter((u) => u.room === r.name),
    budget: r.budget || null,
    waste: roomWaste({ ...data.value, rooms: rooms.value }).find((x) => x.name === r.name) || null,
    rebuild: migration.value.rooms.find((x) => x.name === r.name) || null,
    upgraders: upgraderTime(r, roomSeries.value[r.name]),
    spawnBusy: spawnBusy(r, roomSeries.value[r.name]),
    mineral: mineralList.value.find((m) => m.name === r.name) || null,
  };
});

// ── drawer ─────────────────────────────────────────────────────────────────
const drawerRoom = computed(() => rooms.value.find((r) => r.name === drawerRoomName.value) || null);
function openRoom(name) { drawerRoomName.value = name; }
</script>
