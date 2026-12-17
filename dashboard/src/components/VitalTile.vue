<template>
  <!-- One vital sign: its state in a word, the number, one line of context,
       its limit and its trend. The whole tile goes to the view with the detail. -->
  <component
    :is="to ? 'button' : 'div'"
    :type="to ? 'button' : undefined"
    class="card group relative flex min-w-0 flex-col overflow-hidden px-4 pt-3.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
    :class="[to ? 'card-lift' : '', spark.length ? 'pb-0' : 'pb-3.5']"
    :aria-label="to ? `${label}: ${value}${unit ? ' ' + unit : ''}. ${statusWord}. Open ${toLabel}` : undefined"
    @click="to && $emit('go')"
  >
    <!-- The state as a stripe along the top: seen before anything is read. -->
    <span class="absolute inset-x-0 top-0 h-1" :class="STATE[status].stripe"></span>

    <div class="flex items-center justify-between gap-2">
      <span class="flex min-w-0 items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
        <font-awesome-icon :icon="icon" class="text-[11px] text-slate-400" />
        <span class="truncate">{{ label }}</span>
      </span>
      <span v-if="statusWord" class="inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide" :class="STATE[status].chip">
        <font-awesome-icon :icon="STATE[status].icon" class="text-[9px]" />{{ statusWord }}
      </span>
    </div>

    <div class="mt-2 flex items-end gap-3">
    <div class="min-w-0 flex-1">
    <div class="flex items-baseline gap-1.5">
      <span class="tick-stack">
        <Transition name="tick">
          <span :key="value" class="text-[28px] font-extrabold leading-none tabular-nums text-slate-900">{{ value }}</span>
        </Transition>
      </span>
      <span v-if="unit" class="text-sm font-semibold text-slate-400">{{ unit }}</span>
      <span v-if="delta" class="ml-auto text-xs font-bold tabular-nums" :class="deltaClass">{{ delta.text }}</span>
    </div>

    <p class="mt-1 min-h-[18px] truncate text-xs font-medium text-slate-500" :title="sub">{{ sub }}</p>
    <!-- Out of its usual range now (lib/anomaly.js). -->
    <p v-if="flag" class="mt-0.5 flex items-center gap-1 truncate text-[11px] font-bold" :class="flag.bad ? 'text-rose-600' : 'text-emerald-600'" :title="flag.text">
      <font-awesome-icon :icon="faWaveSquare" class="text-[9px]" />unusual: {{ flag.short }}
    </p>
    </div>

    <!-- Gauge: the ratio against its limit as an arc, its threshold ticked. -->
    <svg
      v-if="gauge && meter" viewBox="0 0 80 46" class="h-[46px] w-20 shrink-0"
      role="meter" :aria-label="label" :aria-valuenow="meter.value" aria-valuemin="0" :aria-valuemax="meter.max"
    >
      <path :d="ARC" fill="none" stroke-width="8" stroke-linecap="round" :class="GAUGE[meter.status || 'neutral'].track" />
      <path
        :d="ARC" fill="none" stroke-width="8" stroke-linecap="round" class="gauge-fill" :class="GAUGE[meter.status || 'neutral'].fill"
        :stroke-dasharray="`${arcFrac * ARC_LEN} ${ARC_LEN}`"
      />
      <line
        v-for="m in meter.markers || []" :key="m.at"
        v-bind="tick(m.at)" stroke-width="2" stroke-linecap="round" class="stroke-slate-500"
      ><title>{{ m.label }}</title></line>
      <text x="40" y="44" text-anchor="middle" class="fill-slate-500 text-[9px] font-bold">{{ Math.round(arcFrac * 100) }}%</text>
    </svg>
    </div>

    <div v-if="meter && !gauge" class="mt-2">
      <Meter :value="meter.value" :max="meter.max" :status="meter.status || 'neutral'" :markers="meter.markers || []" :label="label" thin />
    </div>

    <div v-if="spark.length" class="-mx-4 mt-1 h-11 overflow-hidden">
      <ApexChart v-if="sparkSeries.length > 1" type="area" height="44" :options="sparkOptions" :series="[{ name: label, data: sparkSeries }]" />
    </div>

    <span v-if="to" class="pointer-events-none absolute bottom-2 right-3 text-[11px] font-bold text-indigo-600 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
      {{ toLabel }} <font-awesome-icon :icon="faArrowRight" class="text-[9px]" />
    </span>
  </component>
</template>

<script setup>
import { computed } from 'vue';
import ApexChart from 'vue3-apexcharts';
import { faArrowRight, faCircleCheck, faTriangleExclamation, faCircleExclamation, faWaveSquare } from '@fortawesome/free-solid-svg-icons';
import Meter from './Meter.vue';
import { sparkline, PALETTE } from '../lib/apex.js';
import { STATUS_WORD } from '../lib/health.js';

const props = defineProps({
  label: { type: String, required: true },
  icon: { type: [Object, Array], required: true },
  value: { type: [String, Number], default: '—' },
  unit: { type: String, default: '' },
  sub: { type: String, default: '' },
  // good | warning | critical | neutral
  status: { type: String, default: 'neutral' },
  // { text, good: true|false|null }
  delta: { type: Object, default: null },
  meter: { type: Object, default: null },
  spark: { type: Array, default: () => [] },
  // The view the tile opens; none: a plain tile.
  to: { type: String, default: null },
  toLabel: { type: String, default: 'Details' },
  // Show the meter as an arc beside the value instead of a bar.
  gauge: { type: Boolean, default: false },
  // An unusual movement: { text, short, bad }
  flag: { type: Object, default: null },
});
defineEmits(['go']);

const STATE = {
  neutral: { stripe: 'bg-indigo-400/60', chip: '', icon: null, line: PALETTE.indigo },
  good: { stripe: 'bg-emerald-500', chip: 'bg-emerald-100 text-emerald-700', icon: faCircleCheck, line: PALETTE.emerald },
  warning: { stripe: 'bg-amber-500', chip: 'bg-amber-100 text-amber-700', icon: faTriangleExclamation, line: PALETTE.amber },
  critical: { stripe: 'bg-rose-500', chip: 'bg-rose-100 text-rose-700', icon: faCircleExclamation, line: PALETTE.rose },
};

// A half circle, radius 32, centred low in an 80 × 46 box.
const R = 32;
const CX = 40;
const CY = 38;
const ARC = `M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`;
const ARC_LEN = Math.PI * R;
const GAUGE = {
  neutral: { fill: 'stroke-indigo-500', track: 'stroke-indigo-100' },
  good: { fill: 'stroke-emerald-500', track: 'stroke-emerald-100' },
  warning: { fill: 'stroke-amber-500', track: 'stroke-amber-100' },
  critical: { fill: 'stroke-rose-500', track: 'stroke-rose-100' },
};
const frac = (v) => (props.meter?.max > 0 ? Math.max(0, Math.min(1, (Number(v) || 0) / props.meter.max)) : 0);
const arcFrac = computed(() => frac(props.meter?.value));
function tick(at) {
  const a = Math.PI * (1 - frac(at));
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x1: CX + (R - 7) * c, y1: CY - (R - 7) * s, x2: CX + (R + 7) * c, y2: CY - (R + 7) * s };
}

const statusWord = computed(() => STATUS_WORD[props.status] || '');
const sparkOptions = computed(() => sparkline(STATE[props.status]?.line || PALETTE.indigo));

// At most ~60 points: a sparkline is a shape, not a dataset.
const sparkSeries = computed(() => {
  const v = (props.spark || []).filter((x) => x !== null && x !== undefined && Number.isFinite(Number(x))).map(Number);
  if (v.length <= 60) return v;
  const step = v.length / 60;
  return Array.from({ length: 60 }, (_, i) => v[Math.floor(i * step)]);
});

const deltaClass = computed(() => {
  const g = props.delta?.good;
  return g === true ? 'text-emerald-600' : g === false ? 'text-rose-600' : 'text-slate-500';
});
</script>
