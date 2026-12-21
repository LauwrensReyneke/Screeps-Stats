<template>
  <!-- Every room, around one sortable table: its summary columns or every
       vital as a status cell (the health matrix, as a column mode), sorted
       and filtered the same way. Below it, the room-by-room views that need
       more than a row: the map, the rooms over time, upgrader time and value
       per CPU, one at a time. -->
  <div id="sec-table" class="fold">
    <RoomsOverview
      detailed title="Every room"
      :rooms="colony.rooms.value" :roomSeries="colony.roomSeries.value" :flags="status.roomFlags.value"
      :ledger="colony.data.value.global?.energy?.rooms || {}"
      :sort="route.sort" @update:sort="(s) => (route.sort = s)" @open="openRoom"
    />
  </div>

  <section id="sec-explore" class="fold flex flex-col gap-3">
    <div class="flex flex-wrap items-center gap-3">
      <h2 class="text-base font-medium text-slate-900">Room by room</h2>
      <TabSwitch v-model="explore" label="Room view" :tabs="EXPLORE" />
      <span class="text-xs text-slate-500">{{ exploreNote }}</span>
    </div>
    <RoomMap v-if="explore === 'map'" :rooms="colony.rooms.value" :roomSeries="colony.roomSeries.value" :remote="colony.data.value.global?.remote || {}" :expansion="colony.data.value.global?.expansion || null" @open="openRoom" />
    <RoomTimeline v-else-if="explore === 'time'" :key="`timeline-${colony.loadedRange.value}`" :rooms="colony.rooms.value" :roomSeries="colony.roomSeries.value" @open="openRoom" />
    <UpgraderPanel v-else-if="explore === 'upgraders'" :rooms="colony.rooms.value" :roomSeries="colony.roomSeries.value" :rangeLabel="colony.rangeLabel.value" @open="openRoom" />
    <RoomValue v-else :rooms="colony.rooms.value" :roomSeries="colony.roomSeries.value" :ledger="colony.data.value.global?.energy?.rooms || {}" :rangeLabel="colony.rangeLabel.value" @open="openRoom" />
  </section>
</template>

<script setup>
import { computed } from 'vue';
import RoomsOverview from '../components/RoomsOverview.vue';
import TabSwitch from '../components/TabSwitch.vue';
import RoomMap from '../components/RoomMap.vue';
import RoomTimeline from '../components/RoomTimeline.vue';
import UpgraderPanel from '../components/UpgraderPanel.vue';
import RoomValue from '../components/RoomValue.vue';
import { useColony } from '../composables/context.js';
import { usePref } from '../lib/prefs.js';

const { colony, status, summaries, route, openRoom } = useColony();

const EXPLORE = [
  { key: 'map', label: 'Map' },
  { key: 'time', label: 'Over time' },
  { key: 'upgraders', label: 'Upgraders' },
  { key: 'value', label: 'Value per CPU' },
];
const explore = usePref('rooms.explore', 'map');
const exploreNote = computed(() => ({
  map: 'where rooms sit, remotes and couriers',
  time: 'each room against its target or the cap',
  upgraders: summaries.foldSummary.value.upgraders,
  value: summaries.valueSummary(),
}[explore.value] || ''));
</script>
