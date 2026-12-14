<template>
  <Panel v-if="rows.length" title="Room energy buffers" :icon="faBatteryHalf" :subtitle="subtitle">
    <template #info>
      Energy each room can draw on, as the bot counts it: storage plus the terminal above its 5K market
      reserve, on one scale so rooms compare. The tick is the <b>20K deficit line</b>: below it a room runs a
      small upgrader and stops chemistry work until its buffer recovers, unless its spawn energy is at least
      half full (the bot calls that coping, and keeps it <b>normal</b>). Red: in deficit; amber: under the line
      but coping; green: over it. Lowest first; select a room for its detail.
    </template>
    <MeterList :rows="rows" />
  </Panel>
</template>

<script setup>
import { computed } from 'vue';
import { faBatteryHalf } from '@fortawesome/free-solid-svg-icons';
import Panel from './Panel.vue';
import MeterList from './MeterList.vue';
import { fmtCompact } from '../lib/format.js';

const props = defineProps({ rooms: { type: Array, default: () => [] } });
const emit = defineEmits(['open']);

const DEFICIT_LINE = 20000;
// lib.economy: the terminal's first 5K pays market freight and is not counted.
const TERMINAL_RESERVE = 5000;
const usable = (r) => (Number(r.storageEnergy) || 0) + Math.max(0, (Number(r.terminalEnergy) || 0) - TERMINAL_RESERVE);

const owned = computed(() => props.rooms.filter((r) => r.owned));
// One scale for every row: the fullest room, at least twice the deficit line.
const scale = computed(() => Math.max(DEFICIT_LINE * 2, ...owned.value.map((r) => usable(r))));

const rows = computed(() => owned.value.map((r) => {
  const e = usable(r);
  // The bot's policy decides, not the line alone: under 20K a room whose
  // spawn energy is half full is coping and stays normal.
  const status = r.policy === 'deficit' ? 'critical'
    : (r.policy === 'bootstrap' || e < DEFICIT_LINE) ? 'warning' : 'good';
  return {
    key: r.name,
    label: r.name,
    sub: `${r.policy === 'normal' && e < DEFICIT_LINE ? 'coping' : (r.policy || '—')} · ${Number(r.upgradePerTick || 0).toFixed(0)}/t`,
    value: e,
    max: scale.value,
    display: fmtCompact(e),
    status,
    markers: [{ at: DEFICIT_LINE, label: 'deficit below 20K' }],
    title: `${r.name}: ${Math.round(e).toLocaleString('en')} usable (storage ${fmtCompact(r.storageEnergy || 0)}, terminal ${fmtCompact(r.terminalEnergy || 0)}) · ${r.policy}`,
    onClick: () => emit('open', r.name),
  };
}).sort((a, b) => a.value - b.value));

const subtitle = computed(() => {
  const deficit = owned.value.filter((r) => r.policy === 'deficit').length;
  const under = rows.value.filter((r) => r.value < DEFICIT_LINE).length;
  const total = rows.value.reduce((n, r) => n + r.value, 0);
  return `${fmtCompact(total)} usable · ${deficit} in deficit · ${under - deficit} more under the line but coping`;
});
</script>
