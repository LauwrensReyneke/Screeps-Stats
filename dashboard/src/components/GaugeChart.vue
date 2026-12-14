<template>
  <!-- One headline ratio against its limit, as an ApexCharts radial gauge.
       The fill carries the state; the track is a lighter step of the same
       ramp; the value, its limit and the state are printed, never colour
       alone. -->
  <div class="flex min-w-0 flex-col items-center rounded-2xl border border-slate-200/70 bg-white px-3 pb-3 pt-2" :title="title || undefined">
    <div class="-mb-6 w-full max-w-[220px]">
      <ApexChart type="radialBar" height="190" :options="options" :series="[pct]" />
    </div>
    <div class="text-center">
      <div class="text-2xl font-extrabold leading-none tabular-nums text-slate-900">{{ display }}</div>
      <div class="mt-1 text-sm font-bold text-slate-700">{{ label }}</div>
      <div class="mt-0.5 flex items-center justify-center gap-1 text-xs text-slate-500">
        <font-awesome-icon v-if="STATE[status]" :icon="STATE[status].icon" class="text-[10px]" :class="STATE[status].fg" />
        <span>{{ caption }}</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import ApexChart from 'vue3-apexcharts';
import { faCircleCheck, faTriangleExclamation, faCircleExclamation } from '@fortawesome/free-solid-svg-icons';
import { FONT, statusColors } from '../lib/apex.js';

const props = defineProps({
  value: { type: Number, default: 0 },
  max: { type: Number, default: 100 },
  label: { type: String, required: true },
  display: { type: String, default: '' },
  caption: { type: String, default: '' },
  // good | warning | critical | neutral
  status: { type: String, default: 'neutral' },
  title: { type: String, default: '' },
});

const STATE = {
  good: { icon: faCircleCheck, fg: 'text-emerald-500' },
  warning: { icon: faTriangleExclamation, fg: 'text-amber-500' },
  critical: { icon: faCircleExclamation, fg: 'text-rose-500' },
};

const pct = computed(() => (props.max > 0 ? Math.max(0, Math.min(100, (props.value / props.max) * 100)) : 0));

const options = computed(() => {
  const c = statusColors(props.status);
  return {
    chart: { type: 'radialBar', fontFamily: FONT, sparkline: { enabled: true }, animations: { enabled: true, speed: 600 } },
    colors: [c.fill],
    plotOptions: {
      radialBar: {
        startAngle: -110,
        endAngle: 110,
        hollow: { size: '64%' },
        track: { background: c.track, strokeWidth: '100%', margin: 0 },
        // The figure is printed below in text tokens, not inside in the series colour.
        dataLabels: { show: false },
      },
    },
    stroke: { lineCap: 'round' },
    states: { hover: { filter: { type: 'none' } }, active: { filter: { type: 'none' } } },
    tooltip: { enabled: false },
  };
});
</script>
