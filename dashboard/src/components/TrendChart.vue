<template>
  <!-- A measure over the range: one or more series on one time axis, as lines
       or stacked areas, smooth without passing the data. The deploy and
       setting marks every time chart carries are on it too (lib/apex.js).
       Empty or one point: says so instead of an empty frame. -->
  <div class="min-w-0">
    <div v-if="title || note" class="flex flex-wrap items-baseline justify-between gap-x-3">
      <h3 v-if="title" class="text-sm font-medium text-slate-900">{{ title }}</h3>
      <span v-if="note" class="text-xs text-slate-500">{{ note }}</span>
    </div>
    <ApexChart v-if="enough" :key="chartKey" :type="stacked ? 'area' : 'line'" :height="height" :options="options" :series="shown" />
    <EmptyChart v-else :height="height">{{ empty }}</EmptyChart>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import ApexChart from '../lib/charts.js';
import EmptyChart from './EmptyChart.vue';
import { base, seriesColors, stableOptions, niceBounds } from '../lib/apex.js';

const props = defineProps({
  title: { type: String, default: '' },
  note: { type: String, default: '' },
  // [{ name, data: [[ts, v]], color? }]
  series: { type: Array, default: () => [] },
  // Stacked areas (parts of a whole) or lines (measures side by side).
  stacked: { type: Boolean, default: false },
  height: { type: Number, default: 200 },
  format: { type: Function, default: (v) => (Math.abs(v) >= 100 ? Math.round(v).toLocaleString('en') : (+v).toFixed(1)) },
  axis: { type: Function, default: null },
  // A count or a level that moves in jumps: steps, not curves.
  step: { type: Boolean, default: false },
  // From zero (most quantities); false fits the axis to the data.
  fromZero: { type: Boolean, default: true },
  // Reference lines: [{ y, label }]
  lines: { type: Array, default: () => [] },
  empty: { type: String, default: 'Collecting history — this fills in as snapshots arrive.' },
  // Remount on a range switch (ApexCharts kept the old axis when updated).
  rangeKey: { type: String, default: '' },
});

// A series with nothing but zeros or gaps is a flat line on the axis: left
// out (the legend would name a cause that never happened).
const shown = computed(() => props.series
  .map((s) => ({ ...s, data: (s.data || []).filter(([t, v]) => Number.isFinite(t) && Number.isFinite(v)) }))
  .filter((s) => s.data.length && s.data.some(([, v]) => v !== 0)));
const enough = computed(() => shown.value.some((s) => s.data.length >= 2));
const chartKey = computed(() => `${props.rangeKey}-${shown.value.map((s) => s.name).join('|')}`);

const options = stableOptions(() => {
  const colors = shown.value.map((s, i) => s.color || seriesColors()[i % 8]);
  const vals = shown.value.flatMap((s) => s.data.map(([, v]) => v));
  // Stacked: the top is the sum at each time, not the largest part.
  let ys = vals;
  if (props.stacked) {
    const sums = new Map();
    for (const s of shown.value) for (const [t, v] of s.data) sums.set(t, (sums.get(t) || 0) + Math.max(0, v));
    ys = [...sums.values(), ...vals.filter((v) => v < 0)];
  }
  const { min, max, step } = niceBounds([...ys, ...props.lines.map((l) => l.y)], { fromZero: props.fromZero ? true : undefined });
  const fmt = props.format;
  return base({
    eventLabels: false,
    chart: { stacked: props.stacked },
    colors,
    stroke: { width: props.stacked ? 1.25 : 1.75, curve: props.step ? 'stepline' : 'monotoneCubic' },
    fill: props.stacked ? { type: 'solid', opacity: 0.55 } : { type: 'solid', opacity: 1 },
    legend: { show: props.stacked || shown.value.length > 1, showForSingleSeries: props.stacked },
    yaxis: { min, max, tickAmount: Math.max(1, Math.min(6, Math.round((max - min) / step))), labels: { minWidth: 36, formatter: props.axis || fmt } },
    annotations: {
      yaxis: props.lines.map((l) => ({ y: l.y, borderColor: '#a1a1aa', strokeDashArray: 4, label: { text: l.label, borderWidth: 0, style: { background: 'transparent', color: '#a1a1aa', fontSize: '11px' } } })),
    },
    tooltip: { shared: true, y: { formatter: (v) => (v === null || v === undefined ? '—' : fmt(v)) } },
  });
});
</script>
