<template>
  <div class="min-h-screen">
    <AppHeader
      v-model:range="range"
      v-model:shard="shard"
      :view="route.view"
      :views="VIEWS"
      :badges="status.tabStatus.value"
      :ranges="RANGES"
      :shards="colony.shardOptions.value"
      :status="colony.status.value"
      :snapshotAge="colony.snapshotAge.value"
      :staleReason="colony.staleReason.value"
      :tick="colony.data.value?.tick || 0"
      :refreshing="colony.refreshing.value"
      :previewFor="summaries.previewFor"
      :notify="notify.state.value"
      @update:view="go"
      @refresh="colony.refresh({ force: true })"
      @search="paletteOpen = true"
      @notify="notify.toggle"
    />

    <main class="mx-auto flex w-full max-w-[1400px] flex-col gap-5 px-4 py-8 sm:px-8">
      <!-- Loading: the shape of the view being opened, so nothing jumps. -->
      <template v-if="!colony.data.value && colony.status.value === 'loading'">
        <div class="flex flex-col gap-2" aria-busy="true"><div class="skeleton h-6 w-64"></div><div class="skeleton h-4 w-96 max-w-full"></div></div>
        <template v-if="route.view === 'overview'">
          <div class="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 lg:grid-cols-4">
            <div v-for="i in 4" :key="i" class="flex flex-col gap-3 bg-white p-5"><div class="skeleton h-3 w-20"></div><div class="skeleton h-7 w-28"></div><div class="skeleton h-3 w-32"></div></div>
          </div>
          <div class="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
            <AttentionQueue class="xl:order-2" loading />
            <FocusChart class="xl:order-1" :metrics="[]" loading />
          </div>
          <RoomsOverview loading />
        </template>
        <template v-else>
          <div v-for="i in 3" :key="i" class="card flex flex-col gap-3 p-5"><div class="skeleton h-4 w-48"></div><div class="skeleton h-40 w-full"></div></div>
        </template>
      </template>

      <!-- Error with nothing to show. -->
      <div v-else-if="!colony.data.value" class="card flex flex-col items-center px-6 py-20 text-center" role="alert">
        <font-awesome-icon :icon="faPlugCircleXmark" class="text-xl text-slate-400" />
        <p class="mt-3 text-lg font-medium text-slate-900">Can't reach the stats API</p>
        <p class="mt-1 max-w-md font-mono text-xs text-slate-500">{{ colony.statsError.value }}</p>
        <button type="button" class="btn-primary mt-5" @click="colony.refresh({ force: true })">Try again</button>
      </div>

      <template v-else>
        <!-- Stale: an old snapshot is on screen, and why. -->
        <div v-if="colony.status.value === 'stale'" role="status" class="flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">
          <font-awesome-icon :icon="faClockRotateLeft" class="text-2xs" />
          Snapshot {{ fmtAgo(colony.snapshotAge.value) }} old: <span class="min-w-0 truncate font-mono text-xs">{{ colony.staleReason.value }}</span>
          <button type="button" class="ml-auto text-xs font-medium underline-offset-2 hover:underline" @click="colony.refresh({ force: true })">Retry</button>
        </div>
        <!-- History failed: the charts say so too; this says it once, here. -->
        <div v-if="colony.historyError.value" role="status" class="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-sm text-slate-600">
          <font-awesome-icon :icon="faTriangleExclamation" class="text-2xs text-amber-500" />
          History didn't load, so trends and charts are missing: <span class="min-w-0 truncate font-mono text-xs">{{ colony.historyError.value }}</span>
          <button type="button" class="ml-auto text-xs font-medium underline-offset-2 hover:underline" @click="colony.fetchHistory()">Retry</button>
        </div>

        <!-- A detail view leads with its title, its answer and its sections. -->
        <template v-if="route.view !== 'overview'">
          <div class="rise">
            <p v-if="currentView.group" class="eyebrow mb-1">{{ currentView.group }}</p>
            <h1 class="text-xl font-semibold tracking-[-0.02em] text-slate-900">{{ currentView.title }}</h1>
            <p class="mt-1 max-w-3xl text-sm text-slate-500">{{ currentView.blurb }}</p>
          </div>
          <ViewSummary v-if="summary" :key="`summary-${route.view}`" class="rise" style="animation-delay: 20ms" v-bind="summary" />
          <SectionNav v-if="sections.length > 1" :key="`nav-${route.view}`" :sections="sections" @jump="jumpTo" />
        </template>

        <!-- Each view in its own boundary: one that throws says so and the
             rest of the page keeps updating. Keyed by view, so moving on
             clears the error. -->
        <ErrorBoundary :key="route.view" :name="currentView.label">
          <component :is="VIEW_COMPONENTS[route.view]" />
        </ErrorBoundary>

        <footer class="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 text-xs text-slate-400">
          <span>
            {{ colony.history.value.length }} points over {{ colony.rangeLabel.value }}<span v-if="colony.bucketMs.value"> · one per {{ fmtDuration(colony.bucketMs.value) }}</span><span v-if="colony.data.value.memoryBytes"> · Memory {{ fmtBytes(colony.data.value.memoryBytes) }}</span>
          </span>
          <span class="hidden items-center gap-1.5 sm:inline-flex">
            <kbd class="kbd">⌘K</kbd> search <kbd class="kbd ml-2">1</kbd>–<kbd class="kbd">{{ VIEWS.length }}</kbd> views <kbd class="kbd ml-2">R</kbd> refresh
          </span>
        </footer>
      </template>
    </main>

    <RoomDrawer
      :open="!!drawerRoom" :room="drawerRoom" :series="drawerRoom ? (colony.roomSeries.value[drawerRoom.name] || []) : []"
      :extras="drawerRoom ? status.drawerExtrasFor(drawerRoom) : null"
      @close="route.room = null" @layout="openPlan"
    />
    <CommandPalette :open="paletteOpen" :items="paletteOpen ? paletteItems : []" @close="paletteOpen = false" />
    <StrategyConfirm />
  </div>
</template>

<script setup>
import { computed, defineAsyncComponent, nextTick, onMounted, onUnmounted, provide, reactive, ref, watch } from 'vue';
import { faPlugCircleXmark, faClockRotateLeft, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import AppHeader from './components/AppHeader.vue';
import AttentionQueue from './components/AttentionQueue.vue';
import FocusChart from './components/FocusChart.vue';
import RoomsOverview from './components/RoomsOverview.vue';
import ViewSummary from './components/ViewSummary.vue';
import SectionNav from './components/SectionNav.vue';
import ErrorBoundary from './components/ErrorBoundary.vue';
import RoomDrawer from './components/RoomDrawer.vue';
import CommandPalette from './components/CommandPalette.vue';
import StrategyConfirm from './components/StrategyConfirm.vue';
import OverviewView from './views/OverviewView.vue';
import { useColonyData, RANGES } from './composables/useColonyData.js';
import { useColonyStatus } from './composables/useColonyStatus.js';
import { useViewSummaries } from './composables/useViewSummaries.js';
import { useStrategyActions } from './composables/useStrategyActions.js';
import { useNotify } from './composables/useNotify.js';
import { usePalette } from './composables/usePalette.js';
import { COLONY } from './composables/context.js';
import { parseHash, formatHash } from './lib/route.js';
import { usePref } from './lib/prefs.js';
import { fmtDuration, fmtBytes, fmtAgo } from './lib/format.js';

// Five views to watch the colony, two (Act) to change it.
const VIEWS = [
  { key: 'overview', label: 'Overview', title: 'How the colony is doing',
    blurb: 'Anything that needs you, the vital signs, the rooms that are not OK, and what holds GCL back.' },
  { key: 'rooms', label: 'Rooms', title: 'Every room',
    blurb: 'One sortable table of every room, its summary or every vital; below it, the map, trends, upgraders and value per CPU.' },
  { key: 'growth', label: 'Growth', title: 'GCL and boosts',
    blurb: 'Where controller progress comes from, room by room, and the boost chemistry that multiplies it.' },
  { key: 'economy', label: 'Economy', title: 'Energy and credits',
    blurb: 'Where the energy comes from, goes and is lost; credits and minerals; which rooms run short; the colony over time.' },
  { key: 'systems', label: 'Systems', title: 'CPU and memory',
    blurb: 'CPU against its limit and target, where it goes, what is lost, and what Memory costs.' },
  { key: 'controls', label: 'Controls', group: 'Act', title: 'Strategy controls',
    blurb: 'The bot\'s settings: what the colony\'s state calls for, presets, and every lever with its default. Nothing changes until you apply it.' },
  { key: 'layout', label: 'Layout', group: 'Act', title: 'Room layouts',
    blurb: 'Each room\'s modular plan, what moving onto it costs, and where its rebuild stands. Pick a room to see the map.' },
];
const VIEW_KEYS = VIEWS.map((v) => v.key);
// The Overview is in the first load; each other view loads when first opened
// (one chunk each), so the page starts with what it shows.
const lazy = (load) => defineAsyncComponent({ loader: load, delay: 120 });
const VIEW_COMPONENTS = {
  overview: OverviewView,
  rooms: lazy(() => import('./views/RoomsView.vue')),
  growth: lazy(() => import('./views/GrowthView.vue')),
  economy: lazy(() => import('./views/EconomyView.vue')),
  systems: lazy(() => import('./views/SystemsView.vue')),
  controls: lazy(() => import('./views/ActControlsView.vue')),
  layout: lazy(() => import('./views/ActLayoutView.vue')),
};

// ── where we are: the URL hash (lib/route.js) ──────────────────────────────
// #view[/room][?sort=key.dir&section=id]. A view or room change is a history
// entry (Back returns to it); a sort or section replaces the entry.
const viewPref = usePref('view', 'overview');
const route = reactive(parseHash(location.hash, VIEW_KEYS, VIEW_KEYS.includes(viewPref.value) ? viewPref.value : 'overview'));
function writeHash(push) {
  const h = formatHash(route);
  if (h !== location.hash) window.history[push ? 'pushState' : 'replaceState'](null, '', h);
}
watch(() => [route.view, route.room], () => writeHash(true));
watch(() => [route.sort?.key, route.sort?.dir, route.section], () => writeHash(false));
writeHash(false);
// Back/Forward, or a link to another hash on this page (an old #waste).
function onPop() {
  Object.assign(route, parseHash(location.hash, VIEW_KEYS, 'overview'));
  writeHash(false);
  if (route.section) setTimeout(() => jumpTo(route.section), 50);
}
watch(() => route.view, (v, old) => {
  viewPref.value = v;
  if (old && v !== old && !route.section) window.scrollTo({ top: 0 });
});
const currentView = computed(() => VIEWS.find((v) => v.key === route.view) || VIEWS[0]);

function go(v) {
  if (!VIEW_KEYS.includes(v)) return;
  if (v === route.view) return;
  // A new view starts at its top with no room open (Layout's room would
  // otherwise open as a drawer in the next view).
  route.section = null;
  route.room = null;
  route.view = v;
}
// A view, then a section in it, once the view has drawn.
function goTo(v, section = null) {
  go(v);
  if (section) jumpTo(section);
}
async function jumpTo(id) {
  route.section = id;
  await nextTick();
  // A view loads when first opened (its own chunk): wait for the section to
  // be drawn, up to about two seconds.
  let el = document.getElementById(id);
  for (let i = 0; !el && i < 120; i++) {
    await new Promise((r) => requestAnimationFrame(r));
    el = document.getElementById(id);
  }
  if (!el) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
}
function openRoom(name) { route.room = name; }
function openPlan(name) { route.view = 'layout'; route.room = name; route.section = null; }

// ── data, verdicts, summaries ──────────────────────────────────────────────
const range = usePref('range', '24h');
const shard = usePref('shard', 'all');
const colony = useColonyData({ range, shard });
const status = useColonyStatus(colony, { viewName: (v) => VIEWS.find((x) => x.key === v)?.label || v });
const summaries = useViewSummaries(colony, status);
const actions = useStrategyActions({ refresh: () => colony.refresh({ force: true }) });
const notify = useNotify(status, { onOpen: (a) => (a.room ? openRoom(a.room) : go(a.view || 'overview')) });
const paletteOpen = ref(false);
const paletteItems = usePalette({ views: VIEWS, colony, status, summaries, go, goTo, openRoom, openPlan });

provide(COLONY, { colony, status, summaries, route, go, goTo, openRoom, openPlan });

const summary = computed(() => (colony.data.value ? summaries.summaryFor(route.view) : null));
const sections = computed(() => summaries.sectionsFor(route.view));
// The room drawer: the room in the URL, except in Layout, where the room
// picks the plan on the map instead.
const drawerRoom = computed(() => (route.view === 'layout' || !route.room ? null : colony.rooms.value.find((r) => r.name === route.room) || null));

// A section in the URL on load scrolls into view once the data has drawn.
const stopFirstJump = watch(() => colony.data.value, async (d) => {
  if (!d) return;
  stopFirstJump();
  // The entry animation plays on first paint only (styles.css .booting).
  setTimeout(() => document.documentElement.classList.remove('booting'), 900);
  if (route.section) { await nextTick(); setTimeout(() => jumpTo(route.section), 250); }
});

// ── keys ───────────────────────────────────────────────────────────────────
// Cmd/Ctrl+K or / search; 1-7 views; R refreshes. Not while typing, nor with
// a modifier (browser shortcuts), nor under the drawer or a dialog.
function onKey(e) {
  if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) { paletteOpen.value = !paletteOpen.value; e.preventDefault(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
  const t = e.target;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  if (paletteOpen.value || actions.confirm.value) return;
  if (e.key === '/') { paletteOpen.value = true; e.preventDefault(); return; }
  if (drawerRoom.value) return;
  const n = Number(e.key);
  if (n >= 1 && n <= VIEWS.length) { go(VIEWS[n - 1].key); e.preventDefault(); }
  else if (e.key === 'r' || e.key === 'R') { colony.refresh({ force: true }); e.preventDefault(); }
}

let headerObserver = null;
onMounted(() => {
  document.documentElement.classList.add('booting');
  window.addEventListener('keydown', onKey);
  window.addEventListener('popstate', onPop);
  document.addEventListener('visibilitychange', status.onLeave);
  window.addEventListener('pagehide', status.onLeave);
  // The header's height, for what sticks under it (the section bar) and
  // where a jumped-to section lands. It wraps on a narrow screen.
  const header = document.querySelector('header');
  if (header && window.ResizeObserver) {
    headerObserver = new ResizeObserver(() => document.documentElement.style.setProperty('--header-h', `${header.offsetHeight}px`));
    headerObserver.observe(header);
  }
});
onUnmounted(() => {
  headerObserver?.disconnect();
  actions.dispose();
  window.removeEventListener('keydown', onKey);
  window.removeEventListener('popstate', onPop);
  document.removeEventListener('visibilitychange', status.onLeave);
  window.removeEventListener('pagehide', status.onLeave);
});
</script>
