<template>
  <!-- A headline number in a detail view: its label, its state when not OK,
       the figure, one line of context and, for a ratio, a gauge (or a thin
       bar) against its limit with the thresholds ticked. Figures here change
       in place: only the Overview's KPI cards animate a new value. -->
  <component
    :is="to ? 'button' : 'div'"
    :type="to ? 'button' : undefined"
    class="flex min-w-0 flex-col bg-white px-4 py-3.5 text-left"
    :class="to ? 'transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-400' : ''"
    :aria-label="to ? `${label}: ${value}${unit ? ' ' + unit : ''}. ${statusWord}. Open ${toLabel}` : undefined"
    @click="to && $emit('go')"
  >
    <span class="flex items-center justify-between gap-2">
      <span class="truncate text-xs text-slate-500">{{ label }}</span>
      <StatusPill v-if="status === 'warning' || status === 'critical'" :level="status" />
    </span>

    <span class="mt-1.5 flex items-end justify-between gap-3">
      <span class="flex min-w-0 items-baseline gap-1.5">
        <span class="text-xl font-semibold tracking-[-0.015em] text-slate-900">{{ value }}</span>
        <span v-if="unit" class="text-xs text-slate-400">{{ unit }}</span>
        <span v-if="delta" class="inline-flex items-center gap-0.5 text-xs font-medium" :class="deltaClass">
          <font-awesome-icon :icon="delta.direction === 'up' ? faArrowUp : delta.direction === 'down' ? faArrowDown : faMinus" class="text-[8px]" />{{ delta.text }}
        </span>
      </span>
      <Gauge
        v-if="meter && gauge" class="-mb-1 -mt-2"
        :value="meter.value" :max="meter.max" :status="meter.status || 'neutral'" :markers="meter.markers || []"
        :label="label" :display="meter.display || ''" :caption="meter.caption || ''"
      />
    </span>

    <span v-if="meter && !gauge" class="mt-2 block">
      <Meter :value="meter.value" :max="meter.max" :status="meter.status || 'neutral'" :markers="meter.markers || []" :label="label" thin />
    </span>
    <span class="mt-1.5 block truncate text-xs text-slate-500" :title="sub">{{ sub }}</span>
    <!-- Out of its usual range now (lib/anomaly.js). -->
    <span v-if="flag" class="mt-0.5 block truncate text-xs" :class="flag.bad ? 'text-rose-600' : 'text-emerald-600'" :title="flag.text">
      unusual: {{ flag.short }}
    </span>
  </component>
</template>

<script setup>
import { computed } from 'vue';
import { faArrowUp, faArrowDown, faMinus } from '@fortawesome/free-solid-svg-icons';
import Meter from './Meter.vue';
import Gauge from './Gauge.vue';
import StatusPill from './StatusPill.vue';
import { STATUS_WORD } from '../lib/health.js';

const props = defineProps({
  label: { type: String, required: true },
  value: { type: [String, Number], default: '—' },
  unit: { type: String, default: '' },
  sub: { type: String, default: '' },
  // good | warning | critical | neutral
  status: { type: String, default: 'neutral' },
  // { text, direction?: up|down|flat, good: true|false|null }
  delta: { type: Object, default: null },
  // { value, max, status, markers, display?, caption? }
  meter: { type: Object, default: null },
  // Draw the meter as a gauge beside the figure instead of a bar under it.
  gauge: { type: Boolean, default: false },
  // The view the tile opens; none: a plain tile.
  to: { type: String, default: null },
  toLabel: { type: String, default: 'Details' },
  // An unusual movement: { text, short, bad }
  flag: { type: Object, default: null },
});
defineEmits(['go']);

const statusWord = computed(() => STATUS_WORD[props.status] || '');
const deltaClass = computed(() => {
  const g = props.delta?.good;
  return g === true ? 'text-emerald-600' : g === false ? 'text-rose-600' : 'text-slate-500';
});
</script>
