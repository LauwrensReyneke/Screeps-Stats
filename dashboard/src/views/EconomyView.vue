<template>
  <!-- Where the energy comes from, goes and is lost; the credits; the rooms'
       buffers and the colony over time. Energy lost (from the Waste view,
       2026-12-19) sits beside where the energy goes. -->
  <Fold id="sec-energy" title="Where the energy goes">
    <div class="flex flex-col gap-5">
      <EnergyPanel :energy="g?.energy || null" :rooms="colony.rooms.value" @open="openRoom" />
      <Panel title="Energy over time" subtitle="a tick, where it came from and where it went; deploys and settings marked">
        <div class="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <TrendChart title="Came from" :series="energy.income" stacked :height="200" :range-key="range" :format="perTick" :axis="(v) => v.toFixed(0)" />
          <TrendChart title="Went to" :series="energy.uses" stacked :height="200" :range-key="range" :format="perTick" :axis="(v) => v.toFixed(0)" />
        </div>
      </Panel>
    </div>
  </Fold>
  <Fold id="sec-waste-energy" title="Energy lost" :summary="summaries.foldSummary.value.wasteEnergy">
    <WasteView part="energy" :data="colony.scoped.value" :history="colony.history.value" :avgCpu="status.avgCpu.value" :tickMs="colony.tickMs.value" :rangeKey="range" @open-room="openRoom" />
  </Fold>
  <Fold id="sec-credits" title="Where the credits go" :summary="summaries.foldSummary.value.credits">
    <div class="flex flex-col gap-5">
      <CreditsPanel :flow="g?.creditFlow || null" :tickMs="colony.tickMs.value" @setting="(k) => goTo('controls', `set-${k}`)" />
      <Panel title="Credits over time" :subtitle="`${credits.unit === '/day' ? 'a day' : 'a tick'} at the measured tick length: what was spent on what, and what came back`">
        <div class="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <TrendChart title="Spent on" :series="credits.spend" stacked :height="200" :range-key="range" :format="creditFmt" :axis="(v) => fmtCompact(v)" />
          <TrendChart title="Sales and net" :series="credits.flow" :height="200" :range-key="range" :from-zero="false" :format="creditFmt" :axis="(v) => fmtCompact(v)" :lines="[{ y: 0, label: 'break-even' }]" />
        </div>
      </Panel>
    </div>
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
        <div class="flex flex-col gap-5">
          <RemotePanel :remote="g?.remote || {}" :cpu="colony.data.value.cpu || null" />
          <Panel title="Remote mining over time" subtitle="whether it pays: energy for each CPU it costs, and operations running">
            <div class="grid grid-cols-1 gap-5">
              <TrendChart title="Energy per CPU" :series="remote.perCpu" :height="160" :range-key="range" :format="(v) => v.toFixed(1)" empty="No remote mining measured in this range." />
              <TrendChart title="Operations running" :series="remote.ops" step :height="120" :range-key="range" :format="(v) => Math.round(v).toString()" empty="No remote operations in this range." />
            </div>
          </Panel>
        </div>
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
import Panel from '../components/Panel.vue';
import TrendChart from '../components/TrendChart.vue';
import { creditTrends, energyTrends, remoteTrends } from '../lib/trends.js';
import { fmtCompact, fmtSigned } from '../lib/format.js';
import { useColony } from '../composables/context.js';

const { colony, status, summaries, goTo, openRoom } = useColony();
const g = computed(() => colony.data.value.global);
const range = computed(() => colony.loadedRange.value || '');
const ownedNames = computed(() => colony.ownedRooms.value.map((r) => r.name));
const energy = computed(() => energyTrends(colony.history.value));
const credits = computed(() => creditTrends(colony.history.value, colony.tickMs.value));
const remote = computed(() => remoteTrends(colony.history.value));
const perTick = (v) => `${v.toFixed(1)}/t`;
const creditFmt = (v) => `${fmtSigned(v)}${credits.value.unit}`;
</script>
