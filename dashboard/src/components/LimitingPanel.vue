<template>
  <!-- What holds GCL back, ranked by what is at stake: the top line is the
       lever to pull. Each goes to the view where it can be worked on. -->
  <section class="card flex min-w-0 flex-col">
    <header class="flex items-center gap-1.5 border-b border-slate-200 px-5 py-3">
      <h2 class="text-[14px] font-medium text-slate-900">What limits GCL</h2>
      <InfoPopover label="About what limits GCL">
        Each line is something holding the GCL rate back, with a rough amount of controller progress per tick at stake,
        biggest first. <b>Boosts</b>: unboosted upgrader WORK, at GH2O's +0.8 progress per WORK. <b>Energy</b>: rooms
        whose budget allows less than an RCL8 controller's 15 a tick; the stake is how far each sits under it.
        <b>CPU</b>: remote mining only starts below its gate. Estimates for ranking, not forecasts.
      </InfoPopover>
    </header>

    <p v-if="!factors.length" class="px-5 py-8 text-center text-[13px] text-slate-500">Nothing reported yet.</p>

    <ol v-else class="divide-y divide-slate-200">
      <li v-for="(f, i) in factors" :key="f.key">
        <button
          type="button"
          class="group w-full px-5 py-3 text-left transition-colors hover:bg-slate-50 focus:outline-none focus-visible:bg-slate-50"
          @click="$emit('go', GOES_TO[f.key])"
        >
          <span class="flex items-center gap-2">
            <span class="text-[12px] font-medium text-slate-500">{{ LABEL[f.key] }}</span>
            <span v-if="i === 0 && f.stake >= 1" class="rounded bg-indigo-50 px-1.5 py-px text-[11px] font-medium text-indigo-700">biggest lever</span>
            <span class="ml-auto shrink-0 text-[12px]">
              <template v-if="f.stake >= 1"><span class="font-medium text-slate-900">~{{ Math.round(f.stake) }}</span><span class="text-slate-400"> a tick</span></template>
              <StatusPill v-else level="good" label="not limiting" quiet />
            </span>
          </span>
          <!-- What is at stake, on one scale across the lines. -->
          <span v-if="maxStake > 0 && f.stake >= 1" class="mt-2 block h-1 w-full overflow-hidden rounded-full bg-slate-100">
            <span class="block h-full rounded-full" :class="BAR[f.tone]" :style="{ width: `${Math.min(100, (f.stake / maxStake) * 100)}%` }"></span>
          </span>
          <span class="mt-1.5 block text-[13px] leading-snug text-slate-900">{{ headline(f) }}</span>
          <span v-if="f.detail" class="mt-0.5 line-clamp-2 block text-[12px] text-slate-500" :title="f.detail">{{ f.detail }}</span>
        </button>
      </li>
    </ol>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import InfoPopover from './InfoPopover.vue';
import StatusPill from './StatusPill.vue';
import { limitingFactors } from '../lib/derive.js';

const props = defineProps({ data: { type: Object, default: null } });
defineEmits(['go']);

const factors = computed(() => limitingFactors(props.data));
const maxStake = computed(() => Math.max(0, ...factors.value.map((f) => f.stake)));

const LABEL = { boosts: 'Boosts', energy: 'Energy', cpu: 'CPU' };
const GOES_TO = { boosts: 'growth', energy: 'economy', cpu: 'systems' };

// The factor titles lead with their area ("Boosts: …"); the label above says it.
const headline = (f) => f.title.replace(/^(Boosts|Energy|CPU):\s*/, '');

// The stake bar carries severity; neutral when it is not a problem.
const BAR = { rose: 'bg-rose-500', amber: 'bg-amber-500', emerald: 'bg-slate-400' };
</script>
