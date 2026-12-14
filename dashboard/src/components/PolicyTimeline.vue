<template>
  <Panel v-if="rows.length && columns.length > 1" title="Energy policy over time" :icon="faChartGantt" :subtitle="subtitle">
    <template #info>
      Each room's energy policy across the range, one cell per point. <b>Deficit</b>: storage and terminal under 20K,
      so the room runs a small upgrader and stops chemistry work until its buffer recovers. Rooms that spend their whole
      income on upgrading sit near that line by design; one that is in deficit most of the time is short of income
      (a single source, say), not mismanaged. Rooms are sorted by time in deficit.
    </template>
    <div class="overflow-x-auto">
      <div class="min-w-[640px]">
        <div class="mb-1 flex items-center gap-3">
          <span class="w-20 shrink-0 text-[11px] font-bold uppercase tracking-wide text-slate-400">In deficit</span>
          <div class="flex h-6 flex-1 items-end gap-px">
            <div
              v-for="(c, i) in counts" :key="i" class="flex-1 rounded-t-sm bg-rose-300"
              :style="{ height: `${maxCount ? (c / maxCount) * 100 : 0}%` }" :title="`${c} room${c === 1 ? '' : 's'} in deficit`"
            ></div>
          </div>
          <span class="w-14 shrink-0 text-right text-xs tabular-nums text-slate-500">now {{ counts.at(-1) ?? 0 }}</span>
        </div>
        <div v-for="r in rows" :key="r.name" class="flex items-center gap-3 py-0.5">
          <span class="w-20 shrink-0 text-xs font-bold text-slate-700">{{ r.name }}</span>
          <div class="flex h-3.5 flex-1 gap-px">
            <div v-for="(p, i) in r.cells" :key="i" class="flex-1 first:rounded-l-sm last:rounded-r-sm" :class="COLOR[p] || COLOR.none" :title="p || 'no data'"></div>
          </div>
          <span class="w-14 shrink-0 text-right text-xs tabular-nums" :class="r.share > 0.5 ? 'font-bold text-rose-600' : 'text-slate-500'">
            {{ Math.round(r.share * 100) }}%
          </span>
        </div>
        <div class="mt-2 flex flex-wrap gap-3 pl-[92px] text-[11px] text-slate-500">
          <span v-for="k in ['surplus', 'normal', 'deficit', 'bootstrap']" :key="k" class="inline-flex items-center gap-1">
            <span class="size-2.5 rounded-sm" :class="COLOR[k]"></span>{{ k }}
          </span>
        </div>
      </div>
    </div>
  </Panel>
</template>

<script setup>
import { computed } from 'vue';
import { faChartGantt } from '@fortawesome/free-solid-svg-icons';
import Panel from './Panel.vue';

const props = defineProps({
  roomSeries: { type: Object, default: () => ({}) },
  ownedRooms: { type: Array, default: () => [] },
});

// Normal is quiet so the rooms that run short stand out.
const COLOR = {
  surplus: 'bg-sky-400',
  normal: 'bg-slate-200',
  deficit: 'bg-rose-500',
  bootstrap: 'bg-amber-400',
  none: 'bg-slate-100/50',
};

// One column per time bucket any room reported in.
const columns = computed(() => {
  const keys = new Set();
  for (const name of props.ownedRooms) for (const p of props.roomSeries[name] || []) keys.add(p.bucket ?? p.ts);
  return [...keys].sort((a, b) => a - b);
});

const rows = computed(() => props.ownedRooms.map((name) => {
  const at = new Map((props.roomSeries[name] || []).map((p) => [p.bucket ?? p.ts, p.policy || null]));
  const cells = columns.value.map((k) => at.get(k) || null);
  const known = cells.filter(Boolean);
  const share = known.length ? known.filter((p) => p === 'deficit' || p === 'bootstrap').length / known.length : 0;
  return { name, cells, share };
}).sort((a, b) => b.share - a.share || a.name.localeCompare(b.name)));

const counts = computed(() => columns.value.map((_, i) => rows.value.filter((r) => r.cells[i] === 'deficit').length));
const maxCount = computed(() => Math.max(1, ...counts.value));

const subtitle = computed(() => {
  const chronic = rows.value.filter((r) => r.share > 0.5).map((r) => r.name);
  const avg = counts.value.length ? counts.value.reduce((a, b) => a + b, 0) / counts.value.length : 0;
  return `${avg.toFixed(1)} rooms in deficit on average` + (chronic.length ? ` · mostly in deficit: ${chronic.join(', ')}` : '');
});
</script>
