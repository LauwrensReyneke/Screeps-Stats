<template>
  <!-- Creep CPU by branch: what each role's own decisions cost a run, over
       the range (stored with every frame since 2026-12-21), and where each
       room's lorries spend their runs now. The view that found CPU-30/31,
       and the one that shows whether a deploy fixed it (deploys are marked). -->
  <Panel title="Creep logic by branch" :subtitle="subtitle">
    <template #info>
      Every creep run is filed under its role and the branch it took (bot lib.profile): <b>none</b> is a run
      that did its usual work (an upgrader upgrading at its spot), <b>nap</b> a lorry asleep with nothing to do,
      <b>_trip</b> a lorry walking to a target it chose earlier, and the <b>_move…</b> labels the trips by
      purpose. <b>Logic a run</b> is the CPU of a run less its actions (0.2 each) and the room state it
      happened to build: the cost of the role's own code, which only changes in the code. The lorry table
      is the share of each room's lorry runs on each branch, with its cost a run.
    </template>
    <template #actions>
      <TabSwitch v-model="tab" label="Branch view" :tabs="TABS" />
    </template>

    <TrendChart
      v-if="tab === 'time'" :series="series" :height="240" :range-key="rangeKey"
      :format="(v) => v.toFixed(3)" :axis="(v) => v.toFixed(2)"
      empty="Recorded from 2026-12-21: this fills in as frames arrive."
    />

    <template v-else>
      <p v-if="!lorryRows.length" class="py-6 text-center text-sm text-slate-400">The bot reports this with its profile (CPU-29).</p>
      <div v-else class="-mx-1 overflow-x-auto px-1">
        <table class="w-full min-w-[560px] text-sm">
          <thead class="text-left text-xs text-slate-500">
            <tr>
              <th class="py-1.5 pr-3 font-normal">Room</th>
              <th class="w-1/2 py-1.5 pr-3 font-normal">Lorry runs by branch</th>
              <th class="py-1.5 pr-3 text-right font-normal" title="Share of runs asleep, and their cost a run">Napping</th>
              <th class="py-1.5 text-right font-normal">Costliest branch a run</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in lorryRows" :key="r.room" class="cursor-pointer border-t border-slate-200 hover:bg-slate-50" @click="$emit('open', r.room)">
              <td class="py-2 pr-3 font-mono text-xs font-medium text-slate-900">{{ r.room }}</td>
              <td class="py-2 pr-3">
                <div class="flex h-3 w-full gap-px overflow-hidden rounded bg-slate-100">
                  <div v-for="b in r.bars" :key="b.label" :style="{ width: `${b.share * 100}%`, background: b.color }" :title="`${b.label}: ${fmtPct(b.share)} of runs, ${fmtFixed(b.perRun, 3)} a run`"></div>
                </div>
              </td>
              <td class="whitespace-nowrap py-2 pr-3 text-right tabular-nums" :class="r.nap && r.nap.perRun > 0.1 ? 'font-medium text-amber-700' : 'text-slate-700'">
                <template v-if="r.nap">{{ fmtPct(r.nap.share) }} · {{ fmtFixed(r.nap.perRun, 3) }}</template>
                <template v-else>—</template>
              </td>
              <td class="whitespace-nowrap py-2 text-right text-xs text-slate-600">
                <span class="font-mono">{{ r.costliest.label }}</span> {{ fmtFixed(r.costliest.perRun, 3) }}
              </td>
            </tr>
          </tbody>
        </table>
        <ul class="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
          <li v-for="l in legend" :key="l.label" class="flex items-center gap-1.5"><span class="size-2.5 rounded-sm" :style="{ background: l.color }"></span><span class="font-mono">{{ l.label }}</span></li>
        </ul>
      </div>
    </template>
  </Panel>
</template>

<script setup>
import { computed } from 'vue';
import Panel from './Panel.vue';
import TabSwitch from './TabSwitch.vue';
import TrendChart from './TrendChart.vue';
import { topBranches, branchTrends } from '../lib/trends.js';
import { seriesColors } from '../lib/apex.js';
import { fmtFixed, fmtPct } from '../lib/format.js';
import { usePref } from '../lib/prefs.js';

const props = defineProps({
  history: { type: Array, default: () => [] },
  // The live profile (global.profile): top, lorryRooms.
  profile: { type: Object, default: null },
  rangeKey: { type: String, default: '' },
});
defineEmits(['open']);

const TABS = [{ key: 'time', label: 'Logic over time' }, { key: 'lorries', label: 'Lorries by room' }];
const tab = usePref('systems.branches', 'time');

const keys = computed(() => topBranches(props.profile?.top, 6));
const series = computed(() => branchTrends(props.history, keys.value));
const subtitle = computed(() => (tab.value === 'time'
  ? 'logic a run of the six costliest branches now; deploys marked'
  : 'each room\'s lorry runs now, by branch'));

// One colour per branch label across every room, napping grey.
const labels = computed(() => {
  const set = new Set();
  for (const rows of Object.values(props.profile?.lorryRooms || {})) for (const x of rows) set.add(x.label);
  return [...set].sort((a, b) => (a === 'nap' ? 1 : b === 'nap' ? -1 : a.localeCompare(b)));
});
const colorOf = (label) => (label === 'nap' ? '#a1a1aa' : seriesColors()[labels.value.filter((l) => l !== 'nap').indexOf(label) % 8]);
const legend = computed(() => labels.value.map((label) => ({ label, color: colorOf(label) })));

const lorryRows = computed(() => Object.entries(props.profile?.lorryRooms || {})
  .map(([room, rows]) => {
    const total = rows.reduce((s, x) => s + x.share, 0) || 1;
    const bars = rows.map((x) => ({ ...x, share: x.share / total, color: colorOf(x.label) }));
    const nap = rows.find((x) => x.label === 'nap') || null;
    const costliest = [...rows].sort((a, b) => b.perRun - a.perRun)[0] || { label: '—', perRun: null };
    return { room, bars, nap, costliest };
  })
  // Costliest napping first: where CPU-30's fix matters most.
  .sort((a, b) => (b.nap?.perRun || 0) * (b.nap?.share || 0) - (a.nap?.perRun || 0) * (a.nap?.share || 0) || a.room.localeCompare(b.room)));
</script>
