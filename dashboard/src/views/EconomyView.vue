<template>
  <!-- Where the energy comes from, goes and is lost; the credits; the rooms'
       buffers and the colony over time. Energy lost (from the Waste view,
       2026-12-19) sits beside where the energy goes. -->
  <Fold id="sec-energy" title="Where the energy goes">
    <EnergyPanel :energy="g?.energy || null" :rooms="colony.rooms.value" @open="openRoom" />
  </Fold>
  <Fold id="sec-waste-energy" title="Energy lost" :summary="summaries.foldSummary.value.wasteEnergy">
    <WasteView part="energy" :data="colony.scoped.value" :history="colony.history.value" :avgCpu="status.avgCpu.value" :tickMs="colony.tickMs.value" :rangeKey="range" @open-room="openRoom" />
  </Fold>
  <Fold id="sec-credits" title="Where the credits go" :summary="summaries.foldSummary.value.credits">
    <CreditsPanel :flow="g?.creditFlow || null" :tickMs="colony.tickMs.value" @setting="(k) => goTo('controls', `set-${k}`)" />
  </Fold>
  <Fold id="sec-minerals" title="Minerals" :summary="summaries.foldSummary.value.minerals">
    <MineralsPanel :rooms="colony.rooms.value" :flow="g?.creditFlow || null" :tickMs="colony.tickMs.value" @open="openRoom" />
  </Fold>
  <Fold id="sec-policy" title="Room policy">
    <PolicyTimeline :key="`policy-${range}`" :roomSeries="colony.roomSeries.value" :ownedRooms="ownedNames" />
  </Fold>
  <section :key="`econ-${range}`" class="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
    <Fold id="sec-buffers" title="Buffers">
      <RoomBuffers :rooms="colony.rooms.value" @open="openRoom" />
    </Fold>
    <div class="flex flex-col gap-5">
      <Fold id="sec-remote" title="Remote mining" :summary="summaries.foldSummary.value.remote" :folded="!summaries.remoteActive.value">
        <RemotePanel :remote="g?.remote || {}" :cpu="colony.data.value.cpu || null" />
      </Fold>
      <Fold id="sec-colony" title="Colony over time">
        <ColonyPanel :history="colony.history.value" :roomSeries="colony.roomSeries.value" :ownedRooms="ownedNames" />
      </Fold>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import Fold from '../components/Fold.vue';
import EnergyPanel from '../components/EnergyPanel.vue';
import WasteView from '../components/WasteView.vue';
import CreditsPanel from '../components/CreditsPanel.vue';
import MineralsPanel from '../components/MineralsPanel.vue';
import PolicyTimeline from '../components/PolicyTimeline.vue';
import RoomBuffers from '../components/RoomBuffers.vue';
import RemotePanel from '../components/RemotePanel.vue';
import ColonyPanel from '../components/ColonyPanel.vue';
import { useColony } from '../composables/context.js';

const { colony, status, summaries, goTo, openRoom } = useColony();
const g = computed(() => colony.data.value.global);
const range = computed(() => colony.loadedRange.value || '');
const ownedNames = computed(() => colony.ownedRooms.value.map((r) => r.name));
</script>
