<template>
  <!-- Did it help? Every change in the last week, the hours before it against
       the hours after: better, worse, mixed, or still measuring. -->
  <Panel id="sec-impact" title="Did it help?" :subtitle="`every change and deploy in the last 7 days: the ${hours} hours before against the ${hours} after`">
    <template #info>
      Each deploy of the bot's code, and each settings change, preset or rebuild command, sent from here or typed at the game console, set
      against what followed: the {{ hours }} hours before it against the {{ hours }} hours after (as many as
      have passed). <b>Better</b> or <b>worse</b> counts a move of 5% or more in GCL, upgrading, CPU, credits a
      day, banked energy and the bucket. A change made close to another shares its window, so the two cannot be
      told apart; and a window the history barely recorded is a sample. It shows what followed a change, not
      proof that the change caused it.
    </template>

    <p v-if="!list.length" class="py-6 text-center text-sm text-slate-400">No changes in the last 7 days.</p>
    <ol v-else class="flex flex-col divide-y divide-slate-200">
      <li v-for="c in list" :key="c.ts + c.label" class="py-3">
        <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span class="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-2xs font-medium" :class="CHIP[c.measuring ? 'neutral' : c.status]">
            <font-awesome-icon :icon="c.measuring ? faHourglassHalf : ICON[c.status]" class="text-[9px]" />
            {{ c.measuring ? `measuring, ${fmtFixed(c.afterHours, 1)} of ${c.hours}h` : c.verdict }}
          </span>
          <code class="font-mono text-xs text-slate-900">{{ c.label }}</code>
          <span class="text-xs text-slate-500"><span class="font-mono text-2xs">{{ fmtDateTime(c.ts) }}</span> · {{ c.source }}</span>
          <span v-if="c.thin" class="text-xs font-medium text-amber-700" title="Less than 30% of a window was recorded">thin history</span>
          <span v-if="c.overlaps.length" class="text-xs text-slate-500" :title="c.overlaps.join(', ')">shares its window with {{ c.overlaps.length === 1 ? c.overlaps[0] : `${c.overlaps.length} other changes` }}</span>
        </div>
        <!-- A deploy: the creep branches whose logic a run moved most. -->
        <p v-if="c.moves?.length" class="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
          <span v-for="m in c.moves" :key="m.key">
            <span class="font-mono">{{ m.key }}</span> logic {{ fmtFixed(m.before, 3) }} → {{ fmtFixed(m.after, 3) }}
            <span class="font-medium" :class="m.change < -0.05 ? 'text-emerald-600' : m.change > 0.05 ? 'text-rose-600' : 'text-slate-500'">{{ fmtSigned(m.change * 100, (n) => n.toFixed(0)) }}%</span>
          </span>
        </p>
        <div v-if="c.rows.length" class="mt-2 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 sm:grid-cols-3 lg:grid-cols-6">
          <div v-for="r in c.rows" :key="r.key" class="bg-white px-2.5 py-1.5">
            <p class="truncate text-xs text-slate-500">{{ r.label }}</p>
            <p class="flex items-baseline gap-1.5 text-xs tabular-nums">
              <span class="text-slate-500">{{ r.prevText }}</span>
              <font-awesome-icon :icon="faArrowRight" class="text-[8px] text-slate-300" />
              <span class="font-medium text-slate-900">{{ r.text }}</span>
              <span v-if="r.deltaText" class="ml-auto font-medium" :class="TEXT[r.status]">{{ r.deltaText }}</span>
            </p>
          </div>
        </div>
      </li>
    </ol>
  </Panel>
</template>

<script setup>
import { computed } from 'vue';
import { faHourglassHalf, faCircleCheck, faTriangleExclamation, faCircleMinus, faArrowRight } from '@fortawesome/free-solid-svg-icons';
import Panel from './Panel.vue';
import { impactList } from '../lib/impact.js';
import { fmtDateTime, fmtFixed, fmtSigned } from '../lib/format.js';

const props = defineProps({ impacts: { type: Object, default: null } });

const CHIP = { good: 'bg-emerald-50 text-emerald-700', warning: 'bg-amber-50 text-amber-700', neutral: 'bg-slate-200 text-slate-600' };
const ICON = { good: faCircleCheck, warning: faTriangleExclamation, neutral: faCircleMinus };
const TEXT = { good: 'text-emerald-700', warning: 'text-amber-700', neutral: 'text-slate-500' };

const list = computed(() => impactList(props.impacts));
const hours = computed(() => props.impacts?.hours || 6);
</script>
