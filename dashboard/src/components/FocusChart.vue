<template>
  <!-- The one chart on the Overview: the selected metric over the range,
       with the lines that decide something (a target, a limit, a reserve)
       and what happened marked on the time axis.

       Drawn smooth without passing the data (monotone), credits as steps.
       Built once per metric and range. A poll or a theme switch updates it
       in place (new data morphs, new colours apply); the axis bounds are
       rounded to steps so a refresh that moves the data a little does not
       change the options at all. -->
  <section class="card flex min-w-0 flex-col">
    <header class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
      <div class="min-w-0">
        <h2 class="text-base font-medium text-slate-900">{{ current?.title || current?.label }}</h2>
        <p class="text-xs text-slate-500">{{ current?.note || '' }}<span v-if="current?.note"> · </span>{{ rangeLabel }}</p>
      </div>
      <TabSwitch
        :modelValue="modelValue" label="Metric on the chart" size="md"
        :tabs="metrics.map((m) => ({ key: m.key, label: m.label }))"
        @update:modelValue="$emit('update:modelValue', $event)"
      />
    </header>

    <div class="relative flex-1 px-3 pb-2 pt-3">
      <div v-if="loading" class="flex h-[300px] flex-col justify-end gap-3 px-3 pb-6">
        <div class="skeleton h-3 w-1/3"></div>
        <div class="skeleton h-[220px] w-full"></div>
      </div>
      <!-- History failed to load: say so, not "not enough history". -->
      <div v-else-if="error && !enough" class="flex h-[300px] flex-col items-center justify-center gap-1 text-center" role="alert">
        <font-awesome-icon :icon="faTriangleExclamation" class="text-lg text-amber-500" />
        <p class="mt-1 text-sm font-medium text-slate-700">History didn't load</p>
        <p class="max-w-xs font-mono text-xs text-slate-500">{{ error }}</p>
        <button type="button" class="btn-outline mt-3" @click="$emit('retry')">Try again</button>
      </div>
      <div v-else-if="!enough" class="flex h-[300px] flex-col items-center justify-center gap-1 text-center">
        <p class="text-sm font-medium text-slate-700">Not enough history in {{ rangeLabel }}</p>
        <p class="max-w-xs text-xs text-slate-500">The chart fills in as snapshots arrive. A longer range may already have it.</p>
      </div>
      <ApexChart v-else :key="`${modelValue}-${rangeKey}-${hasPrev && comparePrev}`" type="area" height="300" :options="options" :series="series" />

      <!-- The threshold lines, named in text as well as on the plot, and the
           previous period's line (on or off, remembered). -->
      <ul v-if="enough && (current?.lines?.length || hasPrev)" class="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 pb-1 text-2xs text-slate-500">
        <li v-if="hasPrev">
          <label class="inline-flex cursor-pointer items-center gap-1.5">
            <input v-model="comparePrev" type="checkbox" class="size-3 accent-indigo-500" />
            <span class="h-px w-3.5 border-t border-dashed border-slate-400"></span>the {{ periodWord }} before
          </label>
        </li>
        <li v-for="l in current.lines" :key="l.label" class="inline-flex items-center gap-1.5">
          <span class="h-px w-3.5 border-t border-dashed" :class="l.tone === 'critical' ? 'border-rose-500' : 'border-slate-500'"></span>{{ l.label }}<span v-if="!isNear(l.y)" class="text-slate-400"> (off-scale)</span>
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import ApexChart from '../lib/charts.js';
import TabSwitch from './TabSwitch.vue';
import { base, chrome, PALETTE, stableOptions, niceBounds } from '../lib/apex.js';
import { isDark } from '../lib/theme.js';
import { usePref } from '../lib/prefs.js';

const props = defineProps({
  // [{ key, label, title, note, data: [[ts, v]], format(v), axis(v), lines: [{ y, label, tone }], min?, step? }]
  metrics: { type: Array, default: () => [] },
  modelValue: { type: String, default: '' },
  rangeLabel: { type: String, default: '' },
  // Remounts on a range switch (ApexCharts kept the old axis when updated).
  rangeKey: { type: String, default: '' },
  loading: { type: Boolean, default: false },
  // The history request failed (message), so an empty chart is an error.
  error: { type: String, default: '' },
});
defineEmits(['update:modelValue', 'retry']);

const current = computed(() => props.metrics.find((m) => m.key === props.modelValue) || props.metrics[0] || null);
const points = computed(() => (current.value?.data || []).filter(([t, v]) => Number.isFinite(t) && Number.isFinite(v)));
const enough = computed(() => points.value.length >= 2);
// The period before, drawn faint and dashed behind this one (shifted onto
// this range's time axis by useColonyStatus).
const comparePrev = usePref('overview.comparePrev', true);
const prevPoints = computed(() => (current.value?.prev || []).filter(([t, v]) => Number.isFinite(t) && Number.isFinite(v)));
const hasPrev = computed(() => prevPoints.value.length >= 2);
const showPrev = computed(() => hasPrev.value && comparePrev.value);
const periodWord = computed(() => props.rangeLabel.replace(/^the last /, ''));
const series = computed(() => [
  { name: current.value?.label || '', data: points.value },
  ...(showPrev.value ? [{ name: `the ${periodWord.value} before`, data: prevPoints.value }] : []),
]);
const isNear = (y) => {
  const v = points.value.map(([, x]) => x);
  if (!v.length) return true;
  const lo = Math.min(...v);
  const hi = Math.max(...v);
  const span = Math.max(hi - lo, Math.abs(hi) * 0.05, 1e-9);
  return y >= lo - span * 2 && y <= hi + span * 2;
};
const inRangeLines = computed(() => (current.value?.lines || []).filter((l) => isNear(l.y)));

const options = stableOptions(() => {
  const m = current.value;
  const c = chrome();
  const accent = isDark.value ? '#3987e5' : PALETTE.indigo;
  const fmt = m?.format || ((v) => String(v));
  const axis = m?.axis || fmt;
  const lines = inRangeLines.value.map((l) => ({
    y: l.y,
    borderColor: l.tone === 'critical' ? PALETTE.rose : c.fore,
    strokeDashArray: 4,
    opacity: 0.8,
    label: {
      text: l.label,
      position: 'right',
      textAnchor: 'end',
      borderWidth: 0,
      offsetY: -2,
      style: { background: 'transparent', color: c.fore, fontSize: '11px', fontWeight: 500 },
    },
  }));
  // Lines near the data join the axis range; one far off it (the 1M credit
  // reserve under a 20M balance) would flatten the data, so it stays off the
  // plot and the key says so. From zero when the data comes near it.
  const vals = [...points.value, ...(showPrev.value ? prevPoints.value : [])].map(([, v]) => v);
  const ys = [...vals, ...inRangeLines.value.map((l) => l.y)];
  const { min, max, step } = niceBounds(ys, { fromZero: m?.min === 0 ? true : undefined });
  // One tick per nice step, so every label is a round value on its line
  // (four fixed ticks put labels at 12.5, 15.6, ... rounded to 13, 16).
  const ticks = Math.max(1, Math.min(8, Math.round((max - min) / step)));
  return base({
    chart: { id: `focus-${m?.key}` },
    colors: [accent, c.fore],
    // A metric that moves in discrete steps (credits) is drawn as steps; the
    // previous period is a thin dashed line with no fill.
    stroke: { width: [1.75, 1.25], curve: m?.step ? 'stepline' : 'monotoneCubic', dashArray: [0, 4] },
    fill: { type: ['gradient', 'solid'], opacity: [1, 0], gradient: { shadeIntensity: 1, opacityFrom: 0.14, opacityTo: 0, stops: [0, 100] } },
    markers: { size: 0, hover: { size: 4 } },
    legend: { show: false },
    yaxis: { min, max, tickAmount: ticks, labels: { minWidth: 40, formatter: axis } },
    annotations: { yaxis: lines },
    tooltip: { y: { formatter: fmt } },
  });
});
</script>
