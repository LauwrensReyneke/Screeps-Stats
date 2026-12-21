<template>
  <!-- One decision metric: its value, which way it moved over the range (an
       arrow and a signed figure, coloured only by whether that is good), one
       line of context and its state when it is not OK. Selecting it puts it
       on the focal chart; the link goes to the view with the detail. -->
  <div class="group relative flex min-w-0 flex-col bg-white px-5 pb-4 pt-4 transition-colors" :class="selected ? '' : 'hover:bg-slate-50'">
    <span v-if="selected" class="absolute inset-x-0 top-0 h-[2px] bg-indigo-500" aria-hidden="true"></span>
    <button
      type="button"
      class="absolute inset-0 z-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-400"
      :aria-pressed="selected"
      :aria-label="`${label}: ${value}${unit ? ` ${unit}` : ''}${meter?.caption ? `, gauge ${meter.display || ''} ${meter.caption}` : ''}${delta ? `, ${deltaWord}` : ''}. Show on the chart`"
      @click="$emit('select')"
    ></button>

    <div class="pointer-events-none relative flex items-center justify-between gap-2">
      <span class="truncate text-sm text-slate-500">{{ label }}</span>
      <StatusPill v-if="status === 'warning' || status === 'critical'" :level="status" />
    </div>

    <div class="pointer-events-none relative mt-2 flex items-end justify-between gap-3">
      <div class="flex min-w-0 items-baseline gap-1.5">
        <span class="tick-stack">
          <Transition name="tick">
            <span :key="String(value)" class="text-2xl font-semibold leading-none tracking-[-0.02em] text-slate-900" :title="title || undefined">{{ value }}</span>
          </Transition>
        </span>
        <span v-if="unit" class="truncate text-sm text-slate-400">{{ unit }}</span>
      </div>
      <!-- The value against its limit, its thresholds ticked. -->
      <!-- The gauge names what its arc measures: not always the figure
           beside it (GCL's figure is a rate, its arc the level's progress). -->
      <Gauge
        v-if="meter" class="-mb-1 -mt-3"
        :value="meter.value" :max="meter.max" :status="meter.status || 'neutral'" :markers="meter.markers || []"
        :label="label" :display="meter.display || ''" :caption="meter.caption || ''"
      />
    </div>

    <p class="pointer-events-none relative mt-2.5 flex min-h-[18px] items-center gap-1.5 text-xs">
      <template v-if="delta">
        <span class="inline-flex items-center gap-1 font-medium" :class="deltaTone">
          <font-awesome-icon :icon="deltaIcon" class="text-[9px]" />{{ delta.text }}
        </span>
        <span class="text-slate-400">{{ delta.period }}</span>
      </template>
      <span v-else class="text-slate-400">no change measured yet</span>
    </p>
    <p class="pointer-events-none relative mt-1 truncate text-xs text-slate-500" :title="sub"><template v-if="sub">{{ sub }}</template><template v-else>&nbsp;</template></p>

    <button
      v-if="to"
      type="button"
      class="relative z-10 mt-3 inline-flex w-fit items-center gap-1 text-xs font-medium text-slate-500 reveal hover:text-slate-900"
      @click="$emit('go')"
    >Open {{ toLabel }} <font-awesome-icon :icon="faArrowRight" class="text-[9px]" /></button>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { faArrowRight, faArrowUp, faArrowDown, faMinus } from '@fortawesome/free-solid-svg-icons';
import StatusPill from './StatusPill.vue';
import Gauge from './Gauge.vue';

const props = defineProps({
  label: { type: String, required: true },
  value: { type: [String, Number], default: '—' },
  unit: { type: String, default: '' },
  // The figure in full, on hover (a compact credit balance).
  title: { type: String, default: '' },
  sub: { type: String, default: '' },
  // good | warning | critical | neutral
  status: { type: String, default: 'neutral' },
  // { text, direction: up|down|flat, good: true|false|null, period }
  delta: { type: Object, default: null },
  // { value, max, status, markers, display? }: drawn as a gauge.
  meter: { type: Object, default: null },
  selected: { type: Boolean, default: false },
  to: { type: String, default: null },
  toLabel: { type: String, default: 'details' },
});
defineEmits(['select', 'go']);

const deltaIcon = computed(() => ({ up: faArrowUp, down: faArrowDown }[props.delta?.direction] || faMinus));
const deltaTone = computed(() => {
  const g = props.delta?.good;
  return g === true ? 'text-emerald-600' : g === false ? 'text-rose-600' : 'text-slate-500';
});
const deltaWord = computed(() => {
  const d = props.delta;
  if (!d) return '';
  const judged = d.good === true ? ', better' : d.good === false ? ', worse' : '';
  return `${d.direction === 'up' ? 'up' : d.direction === 'down' ? 'down' : 'flat'} ${d.text} ${d.period}${judged}`;
});
</script>
