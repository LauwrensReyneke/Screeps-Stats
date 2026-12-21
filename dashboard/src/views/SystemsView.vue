<template>
  <!-- CPU against its limit and target, where it goes and what is lost
       (from the Waste view, 2026-12-19), intents, and Memory. -->
  <SystemsHighlights id="sec-sysover" class="fold" :data="colony.scoped.value" :history="colony.history.value" :rangeLabel="colony.rangeLabel.value" @open="openRoom" @section="(id) => goTo('systems', id)" />
  <Fold id="sec-cpu" title="CPU">
    <CpuPanel :key="`cpu-${range}`" :history="colony.history.value" :data="colony.data.value" />
  </Fold>
  <Fold id="sec-cpumap" title="Where CPU went, over time">
    <CpuOverTime :key="`cpumap-${range}`" :history="colony.history.value" :target="status.cpuTarget.value" />
  </Fold>
  <Fold id="sec-waste-cpu" title="CPU lost" :summary="summaries.foldSummary.value.wasteCpu">
    <WasteView part="cpu" :data="colony.scoped.value" :history="colony.history.value" :avgCpu="status.avgCpu.value" :tickMs="colony.tickMs.value" :rangeKey="range" @open-room="openRoom" />
  </Fold>
  <Fold id="sec-intents" title="Intents and logic by role">
    <IntentsPanel :profile="colony.data.value.global?.profile || null" />
  </Fold>
  <Fold id="sec-memory" title="Memory" :summary="summaries.foldSummary.value.memory" folded>
    <MemoryPanel :memory="colony.data.value.global?.memory || null" :overhead="colony.data.value.cpu?.overhead ?? null" :tick="colony.data.value.tick || 0" />
  </Fold>
</template>

<script setup>
import { computed } from 'vue';
import Fold from '../components/Fold.vue';
import SystemsHighlights from '../components/SystemsHighlights.vue';
import CpuPanel from '../components/CpuPanel.vue';
import CpuOverTime from '../components/CpuOverTime.vue';
import WasteView from '../components/WasteView.vue';
import IntentsPanel from '../components/IntentsPanel.vue';
import MemoryPanel from '../components/MemoryPanel.vue';
import { useColony } from '../composables/context.js';

const { colony, status, summaries, goTo, openRoom } = useColony();
const range = computed(() => colony.loadedRange.value || '');
</script>
