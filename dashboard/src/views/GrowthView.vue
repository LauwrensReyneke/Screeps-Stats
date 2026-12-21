<template>
  <!-- GCL and the boosts that speed it up. Charts are keyed by the range of
       the data on screen: ApexCharts kept the old range's axes when updated
       in place, so a range switch remounts them with the new data. -->
  <Fold id="sec-gcl" title="GCL push">
    <GclPanel :key="`gcl-${range}`" :history="colony.history.value" :roomSeries="colony.roomSeries.value" :rooms="colony.rooms.value" :boostStatus="g?.market?.boostBuyStatus || null" :chem="g?.chem || null" :gclExport="g?.gclExport || []" />
  </Fold>
  <Fold id="sec-chem" title="Boost chemistry" :summary="summaries.foldSummary.value.chem">
    <ChemPanel :key="`chem-${range}`" :chem="g?.chem || null" :rooms="colony.rooms.value" :tickMs="colony.tickMs.value" :tick="colony.data.value.tick || 0" :history="colony.history.value" />
  </Fold>
  <Fold id="sec-power" title="Power" :summary="summaries.foldSummary.value.power" folded>
    <PowerPanel :power="g?.power || null" />
  </Fold>
  <Fold id="sec-colonies" title="Colonisation" :summary="summaries.foldSummary.value.colonies" folded>
    <ColonisationPanel :expansion="g?.expansion || null" :tick="colony.data.value.tick || 0" :tickMs="colony.tickMs.value" />
  </Fold>
</template>

<script setup>
import { computed } from 'vue';
import Fold from '../components/Fold.vue';
import GclPanel from '../components/GclPanel.vue';
import ChemPanel from '../components/ChemPanel.vue';
import PowerPanel from '../components/PowerPanel.vue';
import ColonisationPanel from '../components/ColonisationPanel.vue';
import { useColony } from '../composables/context.js';

const { colony, summaries } = useColony();
const g = computed(() => colony.data.value.global);
const range = computed(() => colony.loadedRange.value || '');
</script>
