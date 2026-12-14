<template>
  <section v-if="factors.length" class="card px-5 py-4">
    <div class="flex flex-wrap items-center gap-2">
      <font-awesome-icon :icon="faGaugeHigh" class="text-sm text-indigo-500" />
      <h2 class="text-[15px] font-bold text-slate-900">What limits GCL now</h2>
      <InfoPopover label="About what limits GCL">
        Each line is something holding the GCL rate back, with a rough amount of controller progress per tick at stake,
        biggest first. <b>Boosts</b>: unboosted upgrader WORK, at GH2O's +0.8 progress per WORK. <b>Energy</b>: rooms
        whose buffer is under 20K run small upgraders; the stake is how far each sits under an RCL8 controller's 15 a tick.
        <b>CPU</b>: remote mining only starts below its gate. Estimates for ranking, not forecasts.
      </InfoPopover>
    </div>
    <div class="mt-3 grid gap-2 lg:grid-cols-3">
      <div v-for="(f, i) in factors" :key="f.key" class="rounded-xl border px-3 py-2.5" :class="TONE[f.tone].box">
        <div class="flex items-start justify-between gap-3">
          <p class="text-sm font-bold" :class="i === 0 ? 'text-slate-900' : 'text-slate-700'">{{ f.title }}</p>
          <span v-if="f.stake >= 1" class="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums" :class="TONE[f.tone].pill">
            ~{{ Math.round(f.stake) }}/tick
          </span>
        </div>
        <p class="mt-0.5 text-xs text-slate-600">{{ f.detail }}</p>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { faGaugeHigh } from '@fortawesome/free-solid-svg-icons';
import InfoPopover from './InfoPopover.vue';
import { limitingFactors } from '../lib/derive.js';

const props = defineProps({ data: { type: Object, default: null } });

const factors = computed(() => limitingFactors(props.data));

const TONE = {
  rose: { box: 'border-rose-200 bg-rose-50/60', pill: 'bg-rose-100 text-rose-700' },
  amber: { box: 'border-amber-200 bg-amber-50/60', pill: 'bg-amber-100 text-amber-700' },
  emerald: { box: 'border-slate-200 bg-white', pill: 'bg-emerald-100 text-emerald-700' },
};
</script>
