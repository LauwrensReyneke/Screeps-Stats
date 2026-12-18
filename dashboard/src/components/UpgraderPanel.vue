<template>
  <!-- Where each room's upgrader time goes, and how busy its spawns are: why a
       controller is not fed when the budget allows it. Worst first. -->
  <Panel title="Spawns and upgraders" :icon="faAnglesUp" :subtitle="`over ${rangeLabel}; worst upgrading first, select a room for its detail`">
    <template #info>
      Every tick each upgrader notes what it did (bot lib.activity): <b>upgrading</b> (the upgrade landed),
      <b>waiting for energy</b> (at its spot, empty, the link or container empty too), <b>fetching energy</b>,
      <b>walking</b> to its spot, <b>getting boosted</b>, going to be <b>recycled</b>, or <b>travelling</b>.
      The bar is the share of upgrader time on each. Where a room had <b>no upgrader</b> at all for part of the range (between one dying and the next spawning), the share shows beside its figure. <b>Spawns busy</b> is the share of spawn time spent
      spawning: near 100%, a room cannot spawn a replacement any sooner.
    </template>

    <p v-if="!rows.length" class="py-6 text-center text-[13px] text-slate-400">The bot reports this from the ECO-45 deploy on.</p>
    <div v-else class="-mx-1 overflow-x-auto px-1">
      <table class="w-full min-w-[640px] text-[13px]">
        <thead class="text-left text-[12px] text-slate-500">
          <tr>
            <th class="py-1.5 pr-3 font-normal">Room</th>
            <th class="py-1.5 pr-3 text-right font-normal">Upgraders</th>
            <th class="w-2/5 py-1.5 pr-3 font-normal">Upgrader time</th>
            <th class="py-1.5 pr-3 text-right font-normal">Upgrading</th>
            <th class="py-1.5 text-right font-normal">Spawns busy</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in rows" :key="r.name" class="cursor-pointer border-t border-slate-200 hover:bg-slate-50" @click="$emit('open', r.name)">
            <td class="font-mono text-[12.5px] py-2 pr-3 font-medium text-slate-900">{{ r.name }} <span class="ml-1 font-mono text-[11px] font-normal text-slate-400">RCL{{ r.rcl }}</span></td>
            <td class="py-2 pr-3 text-right tabular-nums">{{ r.t ? r.t.upgraders.toFixed(1) : '—' }}</td>
            <td class="py-2 pr-3">
              <div v-if="r.t && r.t.shares.length" class="flex h-3 w-full gap-px overflow-hidden rounded bg-slate-100">
                <div v-for="s in r.t.shares" :key="s.key" :class="s.cls" :style="{ width: `${s.share * 100}%` }" :title="`${s.label}: ${Math.round(s.share * 100)}%`"></div>
              </div>
              <span v-else class="text-xs text-slate-400">no upgraders</span>
            </td>
            <td class="whitespace-nowrap py-2 pr-3 text-right tabular-nums">
              <span class="font-medium" :class="toneOf(r.t?.upgradeShare, 0.85, 0.6)">{{ r.t?.upgradeShare !== null && r.t?.upgradeShare !== undefined ? `${Math.round(r.t.upgradeShare * 100)}%` : '—' }}</span>
              <!-- Time with no upgrader at all: only where there was some (it is 0 almost everywhere). -->
              <span v-if="r.t?.absent >= 0.03" class="ml-1.5 text-[12px]" :class="r.t.absent >= 0.1 ? 'text-rose-600' : 'text-amber-700'">none {{ Math.round(r.t.absent * 100) }}% of the time</span>
            </td>
            <td class="py-2 text-right tabular-nums" :class="r.busy >= SPAWN_BUSY_HIGH ? 'font-medium text-amber-600' : 'text-slate-700'">
              {{ r.busy !== null ? `${Math.round(r.busy * 100)}%` : '—' }}
            </td>
          </tr>
        </tbody>
      </table>
      <ul class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
        <li v-for="a in ACTS" :key="a.key" class="flex items-center gap-1.5"><span class="h-2.5 w-2.5 rounded-sm" :class="a.cls"></span>{{ a.label }}</li>
      </ul>
    </div>
  </Panel>
</template>

<script setup>
import { computed } from 'vue';
import { faAnglesUp } from '@fortawesome/free-solid-svg-icons';
import Panel from './Panel.vue';
import { ACTS, upgraderTime, spawnBusy, SPAWN_BUSY_HIGH } from '../lib/activity.js';

const props = defineProps({
  rooms: { type: Array, default: () => [] },
  roomSeries: { type: Object, default: () => ({}) },
  rangeLabel: { type: String, default: 'the range' },
});
defineEmits(['open']);

const toneOf = (v, good, warn) => (v === null || v === undefined ? 'text-slate-400' : v >= good ? 'text-emerald-700' : v >= warn ? 'text-amber-600' : 'text-rose-600');

const rows = computed(() => {
  const out = props.rooms.filter((r) => r.owned).map((r) => ({
    name: r.name, rcl: r.rcl, t: upgraderTime(r, props.roomSeries[r.name]), busy: spawnBusy(r, props.roomSeries[r.name]),
  }));
  if (!out.some((x) => x.t || x.busy !== null)) return [];
  // Least time upgrading first; rooms with no data last.
  const key = (x) => (x.t?.upgradeShare ?? 2) - (x.t?.absent || 0);
  return out.sort((a, b) => key(a) - key(b) || a.name.localeCompare(b.name));
});
</script>
