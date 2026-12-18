<template>
  <!-- Where the credits go: what is bought, what is sold, and the net, a day.
       The biggest cost comes first with the setting that controls it. -->
  <Panel title="Where the credits go" :icon="faCoins" :subtitle="subtitle">
    <template #info>
      Credits a tick, averaged over about 3,000 ticks (bot lib.credits), shown per day at the present tick
      length. Every 20 ticks the bot reads the market's transactions since the last look: a resource that came
      in was bought (amount × price), one that went out was sold. Transfers between our own terminals are left
      out. <b>Fees and other</b> is the change in credits the transactions do not explain: order fees, and
      income such as pixel sales.
    </template>

    <p v-if="!report" class="py-6 text-center text-[13px] text-slate-400">
      The bot reports this from the ECO-45 deploy on; until then the credits tile shows only the total's trend.
    </p>

    <template v-else>
      <div class="flex flex-wrap items-baseline gap-x-6 gap-y-2">
        <div>
          <p class="text-[12px] text-slate-500">Net</p>
          <p class="text-[22px] font-semibold tracking-tight" :class="report.net < 0 ? 'text-rose-600' : 'text-emerald-600'">{{ perDay(report.net) }}</p>
        </div>
        <div v-if="report.top">
          <p class="text-[12px] text-slate-500">Biggest cost</p>
          <p class="text-[13px] font-medium text-slate-900">
            {{ report.top.label }}: {{ perDay(report.top.perTick, false) }}
            <span class="font-medium text-slate-500">({{ Math.round(report.top.share * 100) }}% of spending)</span>
          </p>
        </div>
        <button v-if="report.top?.setting" type="button" class="btn-outline ml-auto h-7 px-2.5 text-[12px]" @click="$emit('setting', report.top.setting)">
          Change what it buys →
        </button>
      </div>

      <div class="mt-4 space-y-3">
        <div v-for="side in sides" :key="side.key">
          <div class="mb-1 flex items-baseline justify-between text-[12px] text-slate-500">
            <span>{{ side.label }}</span>
            <span class="tabular-nums text-slate-500">{{ perDay(side.sum, false) }}</span>
          </div>
          <div class="flex h-6 w-full gap-[2px] overflow-hidden rounded-md bg-slate-100">
            <div
              v-for="seg in side.items" :key="seg.key"
              class="flex items-center justify-center overflow-hidden text-[10px] font-medium"
              :class="[seg.cls, /-(100|200|300)$/.test(seg.cls) ? 'text-slate-800' : 'text-snow']" :style="{ width: `${(seg.perTick / scale) * 100}%` }"
              :title="`${seg.label}: ${perDay(seg.perTick, false)} (${Math.round(seg.share * 100)}%)`"
            >
              <span v-if="seg.perTick / scale >= 0.09" class="truncate px-1">{{ seg.short }}</span>
            </div>
          </div>
        </div>
        <ul class="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs text-slate-600">
          <li v-for="seg in legend" :key="seg.key" class="flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-sm" :class="seg.cls"></span>
            {{ seg.label }} <span class="tabular-nums text-slate-400">{{ perDay(seg.perTick, false) }}</span>
          </li>
        </ul>
      </div>

      <div v-if="report.sold.length" class="mt-4 border-t border-slate-200 pt-3">
        <p class="text-[12px] text-slate-500">Sold, by resource</p>
        <!-- Up to three: inline. More: a ranked list with bars on one scale. -->
        <ul v-if="report.sold.length <= 3" class="mt-1.5 flex flex-wrap gap-1.5">
          <li v-for="s in report.sold" :key="s.res" class="rounded-md border border-slate-200 px-2 py-0.5 text-xs text-slate-700">
            <span class="font-mono">{{ s.res }}</span> <span class="font-medium tabular-nums">{{ perDay(s.perTick, false) }}</span>
          </li>
        </ul>
        <ol v-else class="mt-2 flex flex-col gap-1.5">
          <li v-for="s in soldRanked" :key="s.res" class="grid grid-cols-[4rem_1fr_6rem] items-center gap-3 text-[12px]">
            <span class="font-mono text-slate-700">{{ s.res }}</span>
            <span class="h-1.5 overflow-hidden rounded-full bg-slate-100"><span class="block h-full rounded-full bg-emerald-500" :style="{ width: `${(s.perTick / soldMax) * 100}%` }"></span></span>
            <span class="text-right tabular-nums text-slate-900">{{ perDay(s.perTick, false) }}</span>
          </li>
        </ol>
      </div>

      <p v-if="report.missed" class="mt-3 text-xs text-amber-700">
        More than 100 transactions came between two of the bot's looks: some are missing, so buys and sales read low
        and "fees and other" carries the rest.
      </p>
    </template>
  </Panel>
</template>

<script setup>
import { computed } from 'vue';
import { faCoins } from '@fortawesome/free-solid-svg-icons';
import Panel from './Panel.vue';
import { creditReport } from '../lib/credits.js';
import { fmtCompact } from '../lib/format.js';

const props = defineProps({
  flow: { type: Object, default: null },
  tickMs: { type: Number, default: null },
});
defineEmits(['setting']);

const report = computed(() => creditReport(props.flow, props.tickMs));
const soldRanked = computed(() => [...(report.value?.sold || [])].sort((a, b) => b.perTick - a.perTick));
const soldMax = computed(() => Math.max(1e-9, ...soldRanked.value.map((s) => s.perTick)));

// Per day when the tick length is known, else per tick.
function perDay(perTick, sign = true) {
  const r = report.value;
  const v = r?.ticksADay ? perTick * r.ticksADay : perTick;
  const s = sign ? (v > 0 ? '+' : v < 0 ? '−' : '') : '';
  return `${s}${fmtCompact(Math.abs(v))}${r?.ticksADay ? '/day' : '/tick'}`;
}

// Both bars on one scale, so the longer one is the bigger flow.
const scale = computed(() => Math.max(1e-9, report.value?.spend.sum || 0, report.value?.income.sum || 0));
const sides = computed(() => (report.value ? [
  { key: 'spend', label: 'Spent on', ...report.value.spend },
  { key: 'income', label: 'Earned from', ...report.value.income },
] : []));
const legend = computed(() => sides.value.flatMap((s) => s.items));
const subtitle = computed(() => (report.value ? 'what was bought and sold, a day at the present rate' : 'not reported yet'));
</script>
