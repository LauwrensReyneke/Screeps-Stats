<template>
  <!-- CPU against its limit and target, where it goes, what each creep
       branch's own logic costs (and what a deploy did to it), what is lost,
       the colony's size and cost over time, intents, and Memory. -->
  <SystemsHighlights id="sec-sysover" class="fold" :data="colony.scoped.value" :history="colony.history.value" :rangeLabel="colony.rangeLabel.value" @open="openRoom" @section="(id) => goTo('systems', id)" />
  <Fold id="sec-cpu" title="CPU">
    <CpuPanel :key="`cpu-${range}`" :history="colony.history.value" :data="colony.data.value" />
  </Fold>
  <Fold id="sec-cpumap" title="Where CPU went, over time">
    <CpuOverTime :key="`cpumap-${range}`" :history="colony.history.value" :target="status.cpuTarget.value" />
  </Fold>
  <Fold id="sec-branches" title="Creep logic by branch" :summary="branchSummary">
    <BranchCpuPanel :history="colony.history.value" :profile="colony.data.value.global?.profile || null" :range-key="range" @open="openRoom" />
  </Fold>
  <Fold id="sec-waste-cpu" title="CPU lost" :summary="summaries.foldSummary.value.wasteCpu">
    <WasteView part="cpu" :data="colony.scoped.value" :history="colony.history.value" :avgCpu="status.avgCpu.value" :tickMs="colony.tickMs.value" :rangeKey="range" @open-room="openRoom" />
  </Fold>
  <Fold id="sec-size" title="Size and cost over time" :summary="sizeSummary" folded>
    <Panel title="Size and cost over time" subtitle="Memory, creeps and CPU a creep across the range; deploys marked">
      <div class="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <TrendChart title="Memory" note="KB" :series="sys.memory" :height="160" :range-key="range" :from-zero="false" :format="(v) => `${v.toFixed(1)} KB`" :axis="(v) => v.toFixed(0)" />
        <TrendChart title="Creeps" :series="sys.creeps" :height="160" :range-key="range" :from-zero="false" step :format="(v) => Math.round(v).toString()" />
        <TrendChart title="CPU a creep" note="one action is 0.2" :series="sys.perCreep" :height="160" :range-key="range" :from-zero="false" :format="(v) => v.toFixed(3)" :axis="(v) => v.toFixed(2)" />
      </div>
    </Panel>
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
import Panel from '../components/Panel.vue';
import SystemsHighlights from '../components/SystemsHighlights.vue';
import CpuPanel from '../components/CpuPanel.vue';
import CpuOverTime from '../components/CpuOverTime.vue';
import BranchCpuPanel from '../components/BranchCpuPanel.vue';
import TrendChart from '../components/TrendChart.vue';
import WasteView from '../components/WasteView.vue';
import IntentsPanel from '../components/IntentsPanel.vue';
import MemoryPanel from '../components/MemoryPanel.vue';
import { useColony } from '../composables/context.js';
import { systemTrends } from '../lib/trends.js';
import { fmtFixed, fmtBytes } from '../lib/format.js';

const { colony, status, summaries, goTo, openRoom } = useColony();
const range = computed(() => colony.loadedRange.value || '');
const sys = computed(() => systemTrends(colony.history.value));

// The costliest branch now, and its logic a run.
const branchSummary = computed(() => {
  const top = [...(colony.data.value.global?.profile?.top || [])].sort((a, b) => b.perTick - a.perTick)[0];
  return top ? `costliest: ${top.key}, ${fmtFixed(top.perTick, 2)} CPU a tick (${fmtFixed(top.logicPerRun, 3)} logic a run)` : '';
});
const sizeSummary = computed(() => {
  const d = colony.data.value;
  return [d.memoryBytes ? fmtBytes(d.memoryBytes) : null, d.totals?.creeps ? `${d.totals.creeps} creeps` : null,
    d.cpuPerCreep ? `${fmtFixed(d.cpuPerCreep, 3)} CPU a creep` : null].filter(Boolean).join(' · ');
});
</script>
