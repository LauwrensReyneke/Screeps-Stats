<template>
  <!-- Several ratios, one per named row: name, bar and figure, bars aligned.
       Each row's state is printed as a word with an icon beside the figure. -->
  <ul class="grid gap-x-8 gap-y-2.5" :class="columns === 2 ? 'md:grid-cols-2' : ''">
    <li
      v-for="r in rows" :key="r.key || r.label"
      class="grid grid-cols-[6.5rem_1fr_auto] items-center gap-3"
      :class="r.onClick ? 'cursor-pointer rounded-lg -mx-1.5 px-1.5 py-0.5 hover:bg-slate-50' : ''"
      :title="r.title || undefined"
      @click="r.onClick && r.onClick()"
    >
      <div class="min-w-0">
        <div class="truncate text-[13px] font-medium text-slate-800" :class="/^[WE]\d+[NS]\d+$/.test(r.label) ? 'font-mono text-[12.5px]' : ''">{{ r.label }}</div>
        <div v-if="r.sub" class="truncate text-[11px] text-slate-500">{{ r.sub }}</div>
      </div>
      <Meter :value="r.value" :max="r.max" :status="r.status" :markers="r.markers || []" :label="r.label" :title="r.title" thin />
      <div class="flex min-w-[5.5rem] items-center justify-end gap-1.5 text-right">
        <span class="text-[13px] font-medium tabular-nums text-slate-900">{{ r.display }}</span>
        <font-awesome-icon v-if="STATE[r.status]" :icon="STATE[r.status].icon" class="text-[11px]" :class="STATE[r.status].fg" :title="STATE[r.status].word" />
      </div>
    </li>
  </ul>
</template>

<script setup>
import { faCircleCheck, faTriangleExclamation, faCircleExclamation } from '@fortawesome/free-solid-svg-icons';
import Meter from './Meter.vue';

defineProps({
  // [{ key?, label, sub?, value, max, display, status, markers?, title?, onClick? }]
  rows: { type: Array, default: () => [] },
  columns: { type: Number, default: 1 },
});

const STATE = {
  good: { icon: faCircleCheck, fg: 'text-emerald-500', word: 'good' },
  warning: { icon: faTriangleExclamation, fg: 'text-amber-500', word: 'warning' },
  critical: { icon: faCircleExclamation, fg: 'text-rose-500', word: 'critical' },
};
</script>
