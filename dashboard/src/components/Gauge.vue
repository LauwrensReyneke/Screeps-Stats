<template>
  <!-- A value against its limit as a half-circle arc. The fill carries the
       state (the accent when there is none), the track is a hairline step
       off the surface, and the lines that matter are ticked across the arc.
       The figure in the middle says the same thing in text. -->
  <svg
    :viewBox="`0 0 ${W} ${H}`" :class="SIZE[size]" class="shrink-0 overflow-visible"
    role="meter" :aria-label="label" :aria-valuenow="value" aria-valuemin="0" :aria-valuemax="max"
    :aria-valuetext="text"
  >
    <path :d="ARC" fill="none" :stroke-width="STROKE" stroke-linecap="round" class="stroke-slate-100" />
    <path
      v-if="frac > 0"
      :d="ARC" fill="none" :stroke-width="STROKE" stroke-linecap="round" class="gauge-fill" :class="FILL[status] || FILL.neutral"
      :stroke-dasharray="`${frac * LEN} ${LEN}`"
    />
    <line
      v-for="m in markers" :key="m.at" v-bind="tick(m.at)"
      stroke-width="1.5" stroke-linecap="round" class="stroke-slate-500"
    ><title>{{ m.label }}</title></line>
    <text :x="CX" :y="CY - 1" text-anchor="middle" class="fill-slate-900 font-semibold" :style="{ fontSize: `${centerSize}px` }">{{ text }}</text>
    <text v-if="caption" :x="CX" :y="CY + 11" text-anchor="middle" class="fill-slate-500" style="font-size: 9px">{{ caption }}</text>
  </svg>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  value: { type: Number, default: 0 },
  max: { type: Number, default: 100 },
  // good | warning | critical | neutral
  status: { type: String, default: 'neutral' },
  // [{ at, label }] threshold ticks
  markers: { type: Array, default: () => [] },
  label: { type: String, default: '' },
  // The figure in the middle; the share of the limit when not given.
  display: { type: String, default: '' },
  caption: { type: String, default: '' },
  // sm (KPI and tile) | md (drawer)
  size: { type: String, default: 'sm' },
});

// A half circle, radius 40, centred low in a 100 × 54 box.
const W = 100;
const H = 54;
const R = 40;
const CX = 50;
const CY = 48;
const STROKE = 7;
const ARC = `M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`;
const LEN = Math.PI * R;
const SIZE = { sm: 'h-[46px] w-[86px]', md: 'h-[62px] w-[116px]' };
const FILL = {
  neutral: 'stroke-indigo-500',
  good: 'stroke-emerald-500',
  warning: 'stroke-amber-500',
  critical: 'stroke-rose-500',
};

const clamp = (v) => (props.max > 0 ? Math.max(0, Math.min(1, (Number(v) || 0) / props.max)) : 0);
const frac = computed(() => clamp(props.value));
const text = computed(() => props.display || `${Math.round(frac.value * 100)}%`);
const centerSize = computed(() => (text.value.length > 6 ? 12 : 14));

function tick(at) {
  const a = Math.PI * (1 - clamp(at));
  const c = Math.cos(a);
  const s = Math.sin(a);
  const inner = R - STROKE / 2 - 3;
  const outer = R + STROKE / 2 + 3;
  return { x1: CX + inner * c, y1: CY - inner * s, x2: CX + outer * c, y2: CY - outer * s };
}
</script>
