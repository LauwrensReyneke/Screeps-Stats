<template>
  <!-- What holds GCL back, ranked by what is at stake: the top line is the
       lever to pull. Each goes to the view where it can be worked on. -->
  <section class="card flex flex-col px-5 py-4">
    <div class="flex flex-wrap items-center gap-2">
      <font-awesome-icon :icon="faGaugeHigh" class="text-sm text-indigo-500" />
      <h2 class="text-[15px] font-bold text-slate-900">What limits GCL</h2>
      <InfoPopover label="About what limits GCL">
        Each line is something holding the GCL rate back, with a rough amount of controller progress per tick at stake,
        biggest first. <b>Boosts</b>: unboosted upgrader WORK, at GH2O's +0.8 progress per WORK. <b>Energy</b>: rooms
        whose budget allows less than an RCL8 controller's 15 a tick; the stake is how far each sits under it.
        <b>CPU</b>: remote mining only starts below its gate. Estimates for ranking, not forecasts.
      </InfoPopover>
    </div>

    <p v-if="!factors.length" class="py-6 text-center text-sm text-slate-400">Nothing reported yet.</p>

    <ol v-else class="mt-3 flex flex-col gap-2">
      <li v-for="(f, i) in factors" :key="f.key">
        <button
          type="button"
          class="group w-full rounded-xl border px-3 py-2.5 text-left transition-colors hover:border-slate-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
          :class="i === 0 && f.stake >= 1 ? TONE[f.tone].lead : 'border-slate-200'"
          @click="$emit('go', GOES_TO[f.key])"
        >
          <span class="flex items-center gap-2">
            <span class="text-[11px] font-extrabold uppercase tracking-wider" :class="TONE[f.tone].fg">{{ LABEL[f.key] }}</span>
            <span v-if="i === 0 && f.stake >= 1" class="rounded-full bg-indigo-100 px-1.5 text-[10px] font-extrabold uppercase text-indigo-700">biggest lever</span>
            <span class="ml-auto shrink-0 text-xs font-bold tabular-nums text-slate-700">
              <template v-if="f.stake >= 1">~{{ Math.round(f.stake) }}/tick</template>
              <font-awesome-icon v-else :icon="faCircleCheck" class="text-emerald-500" title="not limiting" />
            </span>
          </span>
          <!-- What is at stake, on one scale across the lines. -->
          <span v-if="maxStake > 0" class="mt-1.5 block h-1.5 w-full rounded-full bg-slate-100">
            <span class="block h-full rounded-full" :class="TONE[f.tone].bar" :style="{ width: `${Math.min(100, (f.stake / maxStake) * 100)}%` }"></span>
          </span>
          <span class="mt-1.5 block text-sm font-bold leading-snug text-slate-900">{{ headline(f) }}</span>
          <span v-if="f.detail" class="mt-0.5 line-clamp-2 block text-xs text-slate-500" :title="f.detail">{{ f.detail }}</span>
        </button>
      </li>
    </ol>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { faGaugeHigh, faCircleCheck } from '@fortawesome/free-solid-svg-icons';
import InfoPopover from './InfoPopover.vue';
import { limitingFactors } from '../lib/derive.js';

const props = defineProps({ data: { type: Object, default: null } });
defineEmits(['go']);

const factors = computed(() => limitingFactors(props.data));
const maxStake = computed(() => Math.max(0, ...factors.value.map((f) => f.stake)));

const LABEL = { boosts: 'Boosts', energy: 'Energy', cpu: 'CPU' };
const GOES_TO = { boosts: 'growth', energy: 'economy', cpu: 'systems' };

// The factor titles lead with their area ("Boosts: …"); the label above says it.
const headline = (f) => f.title.replace(/^(Boosts|Energy|CPU):\s*/, '');

const TONE = {
  rose: { fg: 'text-rose-600', bar: 'bg-rose-500', lead: 'border-rose-200 bg-rose-50/50' },
  amber: { fg: 'text-amber-600', bar: 'bg-amber-500', lead: 'border-amber-200 bg-amber-50/50' },
  emerald: { fg: 'text-emerald-600', bar: 'bg-emerald-500', lead: 'border-slate-200' },
};
</script>
