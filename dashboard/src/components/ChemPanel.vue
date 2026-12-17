<template>
  <Panel v-if="chem" title="Boost chemistry" :icon="faFlask" :subtitle="subtitle">
    <template #info>
      Other rooms with labs (satellites) make ZK, UL or OH from their own minerals until the target is met, and
      ship it to the hub. The hub room makes GH2O, an upgrade boost (+80% controller progress per energy), from minerals we mine:
      Z + K → ZK, U + L → UL, O + H → OH, ZK + UL → G, G + H → GH, GH + OH → GH2O. It runs one step at a time in its labs,
      in batches of {{ fmtInt(chem.stepTarget || 1000) }}, and stops at {{ fmtInt(chem.target) }} boosts (GH2O and GH).
      GH2O is shipped to rooms with a boost lab, and GH (+50%) when there is no OH to finish it with; their upgraders
      are boosted as they spawn. Rate and ETA come from what the labs actually made over the last ~1,200 ticks.
    </template>

    <!-- Progress to target -->
    <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div v-for="t in tiles" :key="t.label" class="rounded-xl bg-slate-50 px-3 py-2.5">
        <div class="text-[11px] font-bold uppercase tracking-wide text-slate-400">{{ t.label }}</div>
        <div class="mt-0.5 text-lg font-bold tabular-nums" :class="t.tone || 'text-slate-900'">{{ t.value }}</div>
        <div class="text-xs text-slate-500">{{ t.sub }}</div>
      </div>
    </div>
    <div class="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
      <div class="bar h-full rounded-full bg-indigo-500" :style="{ width: `${pct(boosts, chem.target)}%` }"></div>
    </div>

    <!-- The chain -->
    <div class="mt-5 grid items-stretch gap-2 md:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr_auto_1fr]">
      <template v-for="(col, ci) in columns" :key="col.key">
        <div class="flex flex-col gap-2">
          <div class="text-[11px] font-bold uppercase tracking-wide text-slate-400">{{ col.label }}</div>
          <div
            v-for="n in col.nodes" :key="n.res"
            class="node rounded-xl border px-3 py-2"
            :class="n.active ? 'border-indigo-300 bg-indigo-50 ring-2 ring-indigo-200' : (n.input ? 'border-indigo-200 bg-white' : 'border-slate-200 bg-white')"
          >
            <div class="flex items-baseline justify-between gap-2">
              <span class="flex items-center gap-1.5 font-bold text-slate-900">
                <span v-if="n.active" class="relative flex h-2 w-2">
                  <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-indigo-400 opacity-75"></span>
                  <span class="relative inline-flex h-2 w-2 rounded-full bg-indigo-500"></span>
                </span>
                {{ n.res }}
              </span>
              <span class="tabular-nums text-sm" :class="n.low ? 'text-rose-600' : 'text-slate-600'">{{ fmtCompact(n.amount) }}</span>
            </div>
            <div v-if="n.goal" class="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div class="bar h-full rounded-full" :class="n.active ? 'bg-indigo-500' : 'bg-slate-300'" :style="{ width: `${pct(n.amount, n.goal)}%` }"></div>
            </div>
            <div v-if="n.note" class="mt-1 text-[11px] text-slate-500">{{ n.note }}</div>
          </div>
        </div>
        <div v-if="ci < columns.length - 1" class="hidden items-center justify-center text-slate-300 md:flex">
          <font-awesome-icon :icon="faChevronRight" />
        </div>
      </template>
    </div>

    <!-- Labs right now -->
    <div v-if="labs" class="mt-5 rounded-xl border border-slate-200 px-4 py-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="text-sm font-bold text-slate-900">Labs in {{ chem.hub }}</div>
        <div class="text-xs text-slate-500">
          <span class="font-bold tabular-nums text-slate-900">{{ labs.reacting }}</span> of {{ labs.outputs }} outputs reacting ·
          holding {{ fmtInt(labs.holding) }}
        </div>
      </div>
      <div class="mt-2 grid gap-2 sm:grid-cols-2">
        <div v-for="(inp, i) in labs.inputs" :key="i" class="rounded-lg bg-slate-50 px-3 py-2">
          <div class="flex items-baseline justify-between text-xs">
            <span class="font-bold text-slate-600">Input {{ i === 0 ? 'A' : 'B' }} · wants {{ inp.want || '—' }}</span>
            <span class="tabular-nums" :class="inp.held && inp.held !== inp.want ? 'text-amber-600' : 'text-slate-600'">
              {{ inp.held ? `${fmtInt(inp.amount)} ${inp.held}` : 'empty' }}
            </span>
          </div>
          <div class="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div class="bar h-full rounded-full" :class="inp.held && inp.held !== inp.want ? 'bg-amber-400' : 'bg-emerald-500'" :style="{ width: `${pct(inp.amount, 3000)}%` }"></div>
          </div>
        </div>
      </div>
      <p v-if="labs.blocker" class="mt-2 flex items-center gap-1.5 text-xs font-bold text-amber-600">
        <font-awesome-icon :icon="faTriangleExclamation" /> {{ cap(labs.blocker) }}
      </p>
    </div>

    <!-- Lab time (bot CHEM-24): where the labs' time went, reacting or why not -->
    <div v-if="labTimeGroups.length" class="mt-5">
      <div class="flex items-baseline justify-between">
        <div class="text-[11px] font-bold uppercase tracking-wide text-slate-400">Lab time · share of samples</div>
        <div class="text-xs text-slate-500">last {{ ticksToText(chem.labTime.ticks) }}</div>
      </div>
      <div v-for="g in labTimeGroups" :key="g.key" class="mt-3">
        <p class="mb-1.5 text-xs font-bold text-slate-600">{{ g.title }}</p>
        <MeterList :rows="g.rows" />
      </div>
    </div>

    <!-- Satellites -->
    <div v-if="(chem.satellites || []).length" class="mt-3 flex flex-wrap items-center gap-2 text-xs">
      <span class="font-bold uppercase tracking-wide text-slate-400">Satellites</span>
      <span v-for="s in chem.satellites" :key="s.room" class="rounded-full bg-indigo-50 px-2.5 py-1 font-bold text-indigo-700">
        {{ s.room }}<span v-if="s.line"> (line)</span> · making {{ s.step }}<span v-if="s.since && tick" class="font-normal text-indigo-500"> for {{ ticksToText(tick - s.since) }}</span>
      </span>
    </div>

    <!-- Buying base minerals -->
    <p v-if="chem.buyStatus" class="mt-3 text-xs text-slate-500">
      <span class="font-bold uppercase tracking-wide text-slate-400">Mineral buying</span>
      <span class="ml-2">{{ cap(chem.buyStatus) }}</span>
    </p>

    <!-- Over time: boosts against the GCL rate, and stock -->
    <div v-if="hasMetrics" class="mt-5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="text-[11px] font-bold uppercase tracking-wide text-slate-400">Over time</div>
        <TabSwitch v-model="tab" :tabs="TABS" />
      </div>
      <!-- Two measures, two charts on one time axis (no dual axis). -->
      <template v-if="tab === 'boosts'">
        <p class="mt-2 text-xs font-bold text-slate-600">Upgrader WORK boosted</p>
        <ApexChart :key="`boosts-${idOf(boostOptions)}`" type="area" height="150" :options="boostOptions" :series="boostSeries" />
        <p class="mt-1 text-xs font-bold text-slate-600">GCL progress per hour</p>
        <ApexChart :key="`gcl-${idOf(gclOptions)}`" type="line" height="150" :options="gclOptions" :series="gclSeries" />
      </template>
      <ApexChart v-else key="stock" type="line" height="240" :options="stockOptions" :series="stockSeries" />
      <p class="mt-1 text-[11px] text-slate-400">
        Shaded where the chain stood idle. Recorded from 2026-12-14.
      </p>
    </div>

    <!-- Where the boost goes -->
    <div v-if="boostRooms.length" class="mt-5">
      <div class="flex items-baseline justify-between">
        <div class="text-[11px] font-bold uppercase tracking-wide text-slate-400">Boost rooms · upgrader WORK boosted</div>
        <div class="text-xs text-slate-500">least boosted first</div>
      </div>
      <div class="mt-3">
        <MeterList :rows="boostRows" :columns="2" />
      </div>
    </div>
  </Panel>
</template>

<script setup>
import { computed, ref } from 'vue';
import ApexChart from 'vue3-apexcharts';
import { faFlask, faChevronRight, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import Panel from './Panel.vue';
import TabSwitch from './TabSwitch.vue';
import { fmtInt, fmtCompact, fmtDuration } from '../lib/format.js';
import { base, idOf, PALETTE, stableOptions } from '../lib/apex.js';
import { etaTrend } from '../lib/derive.js';
import MeterList from './MeterList.vue';

const props = defineProps({
  chem: { type: Object, default: null },
  rooms: { type: Array, default: () => [] },
  tickMs: { type: Number, default: null },
  tick: { type: Number, default: 0 },
  history: { type: Array, default: () => [] },
});

// ── over time (history metrics, recorded from 2026-12-14) ────────────────────
const TABS = [{ key: 'boosts', label: 'Boosts vs GCL' }, { key: 'stock', label: 'Stock' }];
const tab = ref('boosts');
const withMetrics = computed(() => props.history.filter((r) => r.metrics && Object.keys(r.metrics).length));
const hasMetrics = computed(() => withMetrics.value.filter((r) => r.metrics.upgradeWork > 0).length >= 3);

const boostSeries = computed(() => [{
  name: 'Boosted',
  data: withMetrics.value
    .filter((r) => r.metrics.upgradeWork > 0)
    .map((r) => [r.ts, Math.round((r.metrics.boostedWork / r.metrics.upgradeWork) * 100)]),
}]);
const gclSeries = computed(() => [{
  name: 'GCL progress/hour',
  data: etaTrend(props.history, { progress: 'gcl_progress', total: 'gcl_progress_total', level: 'gcl_level' }).perHour,
}]);
// Both charts span the same range so their time axes line up.
const xRange = computed(() => {
  const ts = props.history.map((r) => r.ts);
  return ts.length ? { min: Math.min(...ts), max: Math.max(...ts) } : {};
});
// Shade the stretches where the chain stood idle (chemIdle averaged over a
// point: more than half the point idle).
const idleBands = computed(() => {
  const bands = [];
  let start = null;
  const pts = withMetrics.value;
  pts.forEach((r, i) => {
    const idle = (r.metrics.chemIdle || 0) > 0.5;
    if (idle && start === null) start = r.ts;
    if ((!idle || i === pts.length - 1) && start !== null) {
      bands.push({ x: start, x2: r.ts, fillColor: PALETTE.amber, opacity: 0.08, borderColor: 'transparent' });
      start = null;
    }
  });
  return bands;
});
const boostOptions = stableOptions(() => base({
  chart: { group: 'chem-time', id: 'chem-boosts' },
  colors: [PALETTE.indigo],
  stroke: { width: 2 },
  fill: { type: 'gradient', gradient: { opacityFrom: 0.28, opacityTo: 0.03 } },
  xaxis: { ...xRange.value, labels: { show: false } },
  yaxis: { min: 0, max: 100, tickAmount: 2, labels: { minWidth: 40, formatter: (v) => `${Math.round(v)}%` } },
  annotations: { xaxis: idleBands.value },
  legend: { show: false },
  tooltip: { y: { formatter: (v) => `${v}%` } },
}));
const gclOptions = stableOptions(() => base({
  chart: { group: 'chem-time', id: 'chem-gcl' },
  colors: [PALETTE.violet],
  stroke: { width: 2 },
  xaxis: { ...xRange.value },
  yaxis: { tickAmount: 2, labels: { minWidth: 40, formatter: (v) => fmtCompact(v) } },
  annotations: { xaxis: idleBands.value },
  legend: { show: false },
  tooltip: { y: { formatter: (v) => `${fmtCompact(v)}/hour` } },
}));

const STOCK_KEYS = [['gh2o', 'GH2O', PALETTE.indigo], ['gh', 'GH', PALETTE.sky], ['oh', 'OH', PALETTE.teal], ['l', 'L', PALETTE.amber]];
const stockSeries = computed(() => STOCK_KEYS.map(([k, name]) => ({
  name,
  data: withMetrics.value.filter((r) => Number.isFinite(r.metrics[k])).map((r) => [r.ts, Math.round(r.metrics[k])]),
})));
const stockOptions = stableOptions(() => base({
  colors: STOCK_KEYS.map((k) => k[2]),
  yaxis: { labels: { formatter: (v) => fmtCompact(v) } },
  tooltip: { shared: true, y: { formatter: (v) => fmtInt(v) } },
}));

const stock = computed(() => (props.chem && props.chem.stock) || {});
// GH2O is the product; GH counts too (shipped when there is no OH for it).
const boosts = computed(() => (stock.value.GH2O || 0) + (stock.value.GH || 0));
const labs = computed(() => (props.chem && props.chem.labs) || null);

function pct(v, of) {
  return of > 0 ? Math.max(0, Math.min(100, ((Number(v) || 0) / of) * 100)) : 0;
}
function cap(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}
function ticksToText(t) {
  if (!t && t !== 0) return '—';
  return props.tickMs ? fmtDuration(t * props.tickMs) : `${fmtInt(t)} ticks`;
}

const subtitle = computed(() => {
  const c = props.chem;
  if (!c) return '';
  const since = c.stepSince && props.tick ? ` for ${ticksToText(props.tick - c.stepSince)}` : '';
  const doing = c.step ? `making ${c.step}${since}` : 'idle';
  const rate = c.rate !== null && c.rate !== undefined ? ` · ${c.rate.toFixed(1)} units/tick` : '';
  const mode = c.finishing === true ? ' · finishing GH2O (L scarce)' : c.finishing === false ? ' · shipping GH (lab time scarce)' : '';
  return `${c.hub} · ${doing}${rate}${mode}`;
});

const tiles = computed(() => {
  const c = props.chem;
  const b = boosts.value;
  return [
    {
      label: 'Boosts made', value: `${fmtCompact(b)} / ${fmtCompact(c.target)}`,
      sub: `GH2O ${fmtCompact(stock.value.GH2O || 0)} · GH ${fmtCompact(stock.value.GH || 0)} · ${Math.round(pct(b, c.target))}% of target`,
      tone: 'text-indigo-600',
    },
    { label: 'Lab output', value: c.rate !== null && c.rate !== undefined ? `${c.rate.toFixed(1)}/tick` : '—', sub: 'all steps, last ~1,200 ticks' },
    { label: 'To target', value: c.etaTicks ? ticksToText(c.etaTicks) : '—', sub: c.reactionsLeft !== null ? `${fmtInt(c.reactionsLeft)} reaction units left` : '' },
    {
      label: 'Minerals allow',
      value: c.possible !== null ? `${fmtCompact(c.possible)} boosts` : '—',
      sub: c.possible === null || c.possible === undefined ? '' : (c.limit ? `${c.limit} runs out first` : 'enough for the target'),
      tone: c.limit ? 'text-amber-600' : null,
    },
  ];
});

const columns = computed(() => {
  const c = props.chem || {};
  const s = stock.value;
  const step = c.step;
  const inputs = c.stepInputs || [];
  const node = (res, goal, note) => ({
    res, amount: s[res] || 0, goal,
    active: step === res,
    input: inputs.includes(res),
    low: goal === undefined && (s[res] || 0) < 500,
    note,
  });
  const st = c.stepTarget || 1000;
  return [
    { key: 'base', label: 'Minerals', nodes: ['Z', 'K', 'U', 'L', 'H', 'O'].map((r) => node(r, undefined)) },
    { key: 'mid', label: 'Step 1', nodes: [node('ZK', st, 'Z + K'), node('UL', st, 'U + L'), node('OH', st, 'O + H')] },
    { key: 'g', label: 'Step 2', nodes: [node('G', st, 'ZK + UL')] },
    { key: 'gh', label: 'Step 3', nodes: [node('GH', st, 'G + H · shipped without OH')] },
    { key: 'gh2o', label: 'Boost', nodes: [node('GH2O', c.target, 'GH + OH')] },
  ];
});

// One meter per boost room: boosted share of its upgrader WORK; the stock it
// holds is the sub-line, flagged when it is under a boost lab's 150.
// ── lab time (bot CHEM-24) ─────────────────────────────────────────────────
// Reacting is the goal; any blocker over a fifth of the time is worth a look.
const labTimeGroups = computed(() => {
  const lt = props.chem && props.chem.labTime;
  if (!lt) return [];
  const groups = [];
  for (const [key, title] of [['hub', `Hub (${props.chem.hub})`], ['line', `Second line (${props.chem.line || '—'})`], ['sat', 'Satellites']]) {
    const shares = Object.entries(lt[key] || {}).sort((a, b) => b[1] - a[1]);
    if (!shares.length) continue;
    groups.push({
      key,
      title,
      rows: shares.map(([state, share]) => ({
        key: `${key}-${state}`,
        label: state === 'reacting' ? 'Reacting' : 'Blocked',
        sub: state === 'reacting' ? undefined : cap(state),
        value: share * 100,
        max: 100,
        display: `${Math.round(share * 100)}%`,
        status: state === 'reacting' ? (share >= 0.7 ? 'good' : 'warning') : (share >= 0.2 ? 'warning' : 'neutral'),
        title: `${cap(state)}: ${Math.round(share * 100)}% of samples`,
      })),
    });
  }
  return groups;
});

const boostRows = computed(() => boostRooms.value.map((r) => {
  const share = r.work ? r.boosted / r.work : 0;
  return {
    key: r.name,
    label: r.name,
    sub: `${fmtInt(r.stock)} stock${r.stock < 150 ? ' · low' : ''}`,
    value: r.boosted,
    max: Math.max(1, r.work),
    display: `${r.boosted} / ${r.work}`,
    status: !r.work ? 'neutral' : share >= 0.75 ? 'good' : share > 0 ? 'warning' : 'critical',
    title: `${r.name}: ${r.boosted} of ${r.work} upgrader WORK boosted, ${fmtInt(r.stock)} compound in stock`,
  };
}).sort((a, b) => (a.value / a.max) - (b.value / b.max) || a.label.localeCompare(b.label)));

const boostRooms = computed(() => (props.rooms || [])
  .filter((r) => r.owned && r.boostLab)
  .map((r) => ({ name: r.name, stock: r.boostStock || 0, boosted: r.boostedWork || 0, work: r.upgradeWork || 0 }))
  .sort((a, b) => a.name.localeCompare(b.name)));
</script>

<style scoped>
.bar {
  transition: width 700ms cubic-bezier(0.22, 1, 0.36, 1);
}
.node {
  transition: background-color 300ms, border-color 300ms, box-shadow 300ms;
}
</style>
