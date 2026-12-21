<template>
  <!-- A ratio against a limit: the fill carries the state, the track is
       neutral, threshold ticks mark the lines that
       matter. State is never colour alone: the caller prints a status word. -->
  <div
    class="relative w-full rounded-full" :class="[RAMP[status].track, thin ? 'h-1.5' : 'h-2.5']"
    role="meter" :aria-valuenow="value" :aria-valuemin="0" :aria-valuemax="max" :aria-label="label"
    :title="title || undefined"
  >
    <div class="meter-fill h-full rounded-full" :class="RAMP[status].fill" :style="{ width: `${pct(value)}%` }"></div>
    <span
      v-for="(m, i) in markers" :key="`${i}-${m.at}`"
      class="absolute -top-1 bottom-[-4px] w-0.5 rounded-full bg-slate-500/70"
      :style="{ left: `calc(${pct(m.at)}% - 1px)` }"
      :title="m.label"
    ></span>
  </div>
</template>

<script setup>
const props = defineProps({
  value: { type: Number, default: 0 },
  max: { type: Number, default: 100 },
  // good | warning | critical | neutral
  status: { type: String, default: 'neutral' },
  // [{ at, label }] threshold ticks
  markers: { type: Array, default: () => [] },
  label: { type: String, default: '' },
  title: { type: String, default: '' },
  thin: { type: Boolean, default: false },
});

// The fill carries the state; every track is the same neutral hairline step.
const RAMP = {
  neutral: { fill: 'bg-indigo-500', track: 'bg-slate-100' },
  good: { fill: 'bg-emerald-500', track: 'bg-slate-100' },
  warning: { fill: 'bg-amber-500', track: 'bg-slate-100' },
  critical: { fill: 'bg-rose-500', track: 'bg-slate-100' },
};

function pct(v) {
  return props.max > 0 ? Math.max(0, Math.min(100, ((Number(v) || 0) / props.max) * 100)) : 0;
}
</script>

<style scoped>
.meter-fill {
  transition: width 700ms cubic-bezier(0.22, 1, 0.36, 1);
}
</style>
