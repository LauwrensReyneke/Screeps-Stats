<template>
  <!-- Where CPU went over the range, by creep role or by main-loop phase. Two
       questions, two forms: the stack answers "what made the total, against
       the target"; the rows below answer "which part moved, and is it a moment
       or a habit", each on its own scale so a 0.2 phase shows its shape beside
       a 13 one. -->
  <Panel title="Where CPU went, over time" :subtitle="subtitle">
    <template #actions>
      <TabSwitch v-model="by" :tabs="[{ key: 'role', label: 'By role' }, { key: 'phase', label: 'By phase' }]" />
    </template>

    <p v-if="groups.length < 2" class="py-8 text-center text-sm text-slate-400">Not enough history in this range yet.</p>

    <template v-else>
      <!-- The total, built from its parts -->
      <ApexChart :key="`${by}-${idOf(options)}`" type="area" height="240" :options="options" :series="stackSeries" />

      <!-- Each part on its own scale -->
      <table class="mt-4 w-full text-sm">
        <thead>
          <tr class="border-b border-slate-200 text-left text-xs text-slate-500">
            <th class="h-8 pr-3 font-normal">{{ by === 'role' ? 'Role' : 'Phase' }}</th>
            <th class="h-8 w-[40%] pr-3 font-normal">Over the range <span class="text-slate-400">(own scale)</span></th>
            <th class="h-8 pr-3 text-right font-normal">Average</th>
            <th class="h-8 pr-3 text-right font-normal">Peak</th>
            <th class="h-8 text-right font-normal">Change</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-200">
          <tr v-for="r in rows" :key="r.key">
            <td class="py-1.5 pr-3">
              <span class="flex items-center gap-2">
                <span class="size-2 shrink-0 rounded-full" :style="{ background: r.color }"></span>
                <span class="truncate text-slate-900">{{ r.key }}</span>
                <span v-if="r.spiky" class="rounded-md bg-amber-50 px-1.5 text-2xs text-amber-700" :title="`Peaks at ${fmtFixed(r.peak, 2)}, over twice its ${fmtFixed(r.avg, 2)} average: moments, not a habit`">spiky</span>
              </span>
            </td>
            <td class="py-1.5 pr-3">
              <svg viewBox="0 0 100 24" preserveAspectRatio="none" class="h-6 w-full overflow-visible" role="img" :aria-label="`${r.key}: from ${fmtFixed(r.first, 2)} to ${fmtFixed(r.last, 2)}, peak ${fmtFixed(r.peak, 2)}`">
                <line x1="0" x2="100" :y1="r.avgY" :y2="r.avgY" class="stroke-slate-200" stroke-width="1" vector-effect="non-scaling-stroke" />
                <path :d="monotonePath(parsePolyline(r.points))" fill="none" stroke-width="1.5" vector-effect="non-scaling-stroke" stroke-linejoin="round" :style="{ stroke: r.color }" />
              </svg>
            </td>
            <td class="py-1.5 pr-3 text-right text-slate-900">{{ fmtFixed(r.avg, 2) }}</td>
            <td class="py-1.5 pr-3 text-right text-slate-600">{{ fmtFixed(r.peak, 2) }}</td>
            <td class="py-1.5 text-right">
              <!-- CPU up is worse: red; down green; under 0.05 flat. -->
              <span class="inline-flex items-center gap-0.5 text-xs font-medium" :class="Math.abs(r.change) < 0.05 ? 'text-slate-400' : r.change > 0 ? 'text-rose-600' : 'text-emerald-600'">
                <font-awesome-icon :icon="Math.abs(r.change) < 0.05 ? faMinus : r.change > 0 ? faArrowUp : faArrowDown" class="text-[8px]" />{{ Math.abs(r.change).toFixed(2) }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
      <p class="mt-2 text-2xs text-slate-400">
        Change: the last fifth of the range against the first. Parts under 0.05 a tick on average are left out{{ hidden ? ` (${hidden})` : '' }}.
      </p>
    </template>
  </Panel>
</template>

<script setup>
import { monotonePath, parsePolyline } from '../lib/smooth.js';
import { fmtFixed } from '../lib/format.js';
import { computed } from 'vue';
import ApexChart from '../lib/charts.js';
import { faArrowUp, faArrowDown, faMinus } from '@fortawesome/free-solid-svg-icons';
import Panel from './Panel.vue';
import TabSwitch from './TabSwitch.vue';
import { base, idOf, PALETTE, seriesColors, stableOptions } from '../lib/apex.js';
import { usePref } from '../lib/prefs.js';

const props = defineProps({
  history: { type: Array, default: () => [] },
  // The CPU target (remote spawning stops above it), drawn on the phase stack.
  target: { type: Number, default: null },
});

const by = usePref('cpuHeatmap', 'role');
// At most this many points: averaged buckets keep the stack readable.
const MAX_POINTS = 90;
// Series drawn in the stack; the rest fold into "other".
const STACK_TOP = 6;
const MIN_AVG = 0.05;

// Each point is a stats tick, the one tick in STATS_EVERY that collects
// stats: read off it, stats collection looked like a 2-3 CPU phase when it
// costs ~0.1 a tick. Spread over the ticks between, as the CPU panel does.
const STATS_EVERY = 20;
const STATS_LABEL = `statsCollect (1 tick in ${STATS_EVERY})`;
function phasesOf(r) {
  const out = {};
  for (const [k, v] of Object.entries(r.phases || {})) {
    if (k === 'total') continue;
    if (k === 'statsCollect') out[STATS_LABEL] = (Number(v) || 0) / STATS_EVERY;
    else out[k] = Number(v) || 0;
  }
  return out;
}
const source = (r) => (by.value === 'role'
  ? Object.fromEntries(Object.entries(r.roles_cpu || {}).map(([k, v]) => [k, Number(v?.cpu) || 0]))
  : phasesOf(r));

const withData = computed(() => props.history.filter((r) => Object.keys(source(r)).length));

// Consecutive points averaged into at most MAX_POINTS buckets.
const groups = computed(() => {
  const pts = withData.value;
  const size = Math.max(1, Math.ceil(pts.length / MAX_POINTS));
  const out = [];
  for (let i = 0; i < pts.length; i += size) {
    const grp = pts.slice(i, i + size);
    const sum = {};
    for (const r of grp) for (const [k, v] of Object.entries(source(r))) sum[k] = (sum[k] || 0) + v;
    for (const k in sum) sum[k] /= grp.length;
    out.push({ ts: Number(grp[0].ts), v: sum });
  }
  return out;
});

const keys = computed(() => {
  const total = {};
  for (const g of groups.value) for (const [k, v] of Object.entries(g.v)) total[k] = (total[k] || 0) + v;
  const n = Math.max(1, groups.value.length);
  return Object.entries(total).map(([k, t]) => ({ key: k, avg: t / n })).sort((a, b) => b.avg - a.avg);
});

// Colours by rank over the range (stable while the range is), the first slots
// in fixed order; "other" is the neutral grey.
const colorOf = computed(() => Object.fromEntries(keys.value.slice(0, STACK_TOP).map((k, i) => [k.key, seriesColors()[i]])));

const stackSeries = computed(() => {
  const top = keys.value.slice(0, STACK_TOP).map((k) => k.key);
  const series = top.map((k) => ({ name: k, data: groups.value.map((g) => [g.ts, +(g.v[k] || 0).toFixed(3)]) }));
  if (keys.value.length > STACK_TOP) {
    series.push({ name: 'other', data: groups.value.map((g) => [g.ts, +Object.entries(g.v).filter(([k]) => !top.includes(k)).reduce((s, [, v]) => s + v, 0).toFixed(3)]) });
  }
  return series;
});

const options = stableOptions(() => base({
  chart: { stacked: true },
  colors: [...stackSeries.value.slice(0, STACK_TOP).map((s) => colorOf.value[s.name]), PALETTE.muted],
  stroke: { width: 1 },
  fill: { type: 'solid', opacity: 0.8 },
  legend: { position: 'top', horizontalAlign: 'left' },
  // Array form: stacked charts lost the formatter on updateOptions with an
  // object y-axis (see ColonyPanel).
  yaxis: [{ min: 0, labels: { minWidth: 32, formatter: (v) => Number(v).toFixed(0) } }],
  annotations: by.value === 'phase' && props.target ? {
    yaxis: [{ y: props.target, yAxisIndex: 0, borderColor: PALETTE.slate, strokeDashArray: 4, label: { text: `target ${props.target}`, position: 'right', textAnchor: 'end', borderWidth: 0, offsetY: -2, style: { background: 'transparent', color: PALETTE.slate, fontSize: '11px' } } }],
  } : {},
  tooltip: { shared: true, y: { formatter: (v) => `${Number(v).toFixed(2)} CPU` } },
}));

// One row per part worth showing, each on its own scale.
const rows = computed(() => keys.value.filter((k) => k.avg >= MIN_AVG).map((k) => {
  const v = groups.value.map((g) => g.v[k.key] || 0);
  const lo = Math.min(...v);
  const hi = Math.max(...v);
  // Never narrower than a tenth of its own average: a steady part stays flat.
  const span = Math.max(hi - lo, k.avg * 0.1, 1e-6);
  const mid = (hi + lo) / 2;
  const y = (x) => 22 - ((x - (mid - span / 2)) / span) * 20;
  const n = v.length;
  const fifth = Math.max(1, Math.round(n / 5));
  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  return {
    key: k.key,
    avg: k.avg,
    peak: hi,
    first: v[0],
    last: v.at(-1),
    change: mean(v.slice(-fifth)) - mean(v.slice(0, fifth)),
    spiky: hi > k.avg * 2 && hi - k.avg > 0.3,
    color: colorOf.value[k.key] || PALETTE.muted,
    points: v.map((x, i) => `${n > 1 ? ((i / (n - 1)) * 100).toFixed(2) : 50},${y(x).toFixed(2)}`).join(' '),
    avgY: y(k.avg),
  };
}));
const hidden = computed(() => keys.value.filter((k) => k.avg < MIN_AVG).map((k) => k.key).join(', '));

const subtitle = computed(() => {
  const top = keys.value[0];
  const total = keys.value.reduce((s, k) => s + k.avg, 0);
  if (!top) return by.value === 'role' ? 'CPU a tick by creep role' : 'CPU a tick by main-loop phase';
  return `${by.value === 'role' ? 'By creep role' : 'By main-loop phase'}: ${total.toFixed(1)} a tick on average, ${Math.round((top.avg / total) * 100)}% of it ${top.key}`;
});
</script>
