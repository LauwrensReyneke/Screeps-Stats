<template>
  <!-- The one chart on the Overview: the selected metric over the range,
       with the lines that decide something (a target, a limit, a reserve)
       and what happened marked on the time axis. -->
  <section class="card flex min-w-0 flex-col">
    <header class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
      <div class="min-w-0">
        <h2 class="text-[14px] font-medium text-slate-900">{{ current?.title || current?.label }}</h2>
        <p class="text-[12px] text-slate-500">{{ current?.note || '' }}<span v-if="current?.note"> · </span>{{ rangeLabel }}</p>
      </div>
      <div role="tablist" aria-label="Metric" class="flex h-8 items-center rounded-md border border-slate-200 p-0.5">
        <button
          v-for="m in metrics" :key="m.key" type="button" role="tab"
          class="h-full rounded-[5px] px-2.5 text-[12px] font-medium transition-colors"
          :class="m.key === modelValue ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:text-slate-900'"
          :aria-selected="m.key === modelValue"
          @click="$emit('update:modelValue', m.key)"
        >{{ m.label }}</button>
      </div>
    </header>

    <div class="relative flex-1 px-3 pb-2 pt-3">
      <div v-if="loading" class="flex h-[300px] flex-col justify-end gap-3 px-3 pb-6">
        <div class="skeleton h-3 w-1/3"></div>
        <div class="skeleton h-[220px] w-full"></div>
      </div>
      <div v-else-if="!enough" class="flex h-[300px] flex-col items-center justify-center gap-1 text-center">
        <p class="text-[13px] font-medium text-slate-700">Not enough history in {{ rangeLabel }}</p>
        <p class="max-w-xs text-[12px] text-slate-500">The chart fills in as snapshots arrive. A longer range may already have it.</p>
      </div>
      <ApexChart v-else :key="`${modelValue}-${rangeKey}-${idOf(options)}`" type="area" height="300" :options="options" :series="series" />

      <!-- The threshold lines, named in text as well as on the plot. -->
      <ul v-if="enough && current?.lines?.length" class="flex flex-wrap gap-x-4 gap-y-1 px-3 pb-1 text-[11px] text-slate-500">
        <li v-for="l in current.lines" :key="l.label" class="inline-flex items-center gap-1.5">
          <span class="h-px w-3.5 border-t border-dashed" :class="l.tone === 'critical' ? 'border-rose-500' : 'border-slate-500'"></span>{{ l.label }}<span v-if="!isNear(l.y)" class="text-slate-400"> (off-scale)</span>
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import ApexChart from 'vue3-apexcharts';
import { base, chrome, idOf, PALETTE, stableOptions } from '../lib/apex.js';
import { isDark } from '../lib/theme.js';

const props = defineProps({
  // [{ key, label, title, note, data: [[ts, v]], format(v), axis(v), lines: [{ y, label, tone }], min?, step? }]
  metrics: { type: Array, default: () => [] },
  modelValue: { type: String, default: '' },
  rangeLabel: { type: String, default: '' },
  // Remounts on a range switch (ApexCharts kept the old axis when updated).
  rangeKey: { type: String, default: '' },
  loading: { type: Boolean, default: false },
});
defineEmits(['update:modelValue']);

const current = computed(() => props.metrics.find((m) => m.key === props.modelValue) || props.metrics[0] || null);
const points = computed(() => (current.value?.data || []).filter(([t, v]) => Number.isFinite(t) && Number.isFinite(v)));
const enough = computed(() => points.value.length >= 2);
const series = computed(() => [{ name: current.value?.label || '', data: points.value }]);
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
      style: { background: 'transparent', color: c.fore, fontSize: '10px', fontWeight: 500 },
    },
  }));
  const vals = points.value.map(([, v]) => v);
  // Lines near the data join the axis range; one far off it (the 1M credit
  // reserve under a 20M balance) would flatten the data, so it stays off the
  // plot and the key says so.
  const ys = [...vals, ...inRangeLines.value.map((l) => l.y)];
  const lo = ys.length ? Math.min(...ys) : 0;
  const hi = ys.length ? Math.max(...ys) : 1;
  const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.1 || 1;
  return base({
    chart: { id: `focus-${m?.key}` },
    colors: [accent],
    // A metric that moves in discrete steps (credits) is drawn as steps.
    stroke: { width: 1.75, curve: m?.step ? 'stepline' : 'straight' },
    fill: { type: 'gradient', gradient: { shadeIntensity: 1, opacityFrom: 0.14, opacityTo: 0, stops: [0, 100] } },
    markers: { size: 0, hover: { size: 4 } },
    legend: { show: false },
    yaxis: {
      // From zero when the data comes near it; otherwise fitted to the data,
      // so a level that moves a few percent (a balance) still shows its steps.
      min: m?.min ?? (lo >= 0 && lo <= hi * 0.5 ? 0 : lo - pad),
      max: hi + pad,
      tickAmount: 4,
      forceNiceScale: true,
      labels: { minWidth: 40, formatter: axis },
    },
    annotations: { yaxis: lines },
    tooltip: { y: { formatter: fmt } },
  });
});
</script>
