<template>
  <!-- Decide in a glance: the verdict, four decision metrics, what needs you
       beside the chart the metrics drive, the rooms that are not OK, and the
       context on demand. Below xl the queue comes before the chart: the
       blockers are the first thing under the KPIs on a laptop. -->
  <section class="rise flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
    <div class="min-w-0">
      <h1 class="flex items-center gap-2.5 text-xl font-semibold tracking-[-0.02em] text-slate-900">
        {{ status.verdict.value.headline }}
        <StatusPill v-if="status.verdict.value.level !== 'good'" :level="status.verdict.value.level" />
      </h1>
      <p class="mt-1 text-sm text-slate-500">{{ status.verdict.value.detail }}</p>
    </div>
    <p class="font-mono text-2xs text-slate-400">
      tick {{ fmtInt(colony.data.value.tick) }}<span v-if="colony.data.value.ts"> · read {{ fmtTime(colony.data.value.ts) }}</span>
    </p>
  </section>

  <section class="rise grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-2 xl:grid-cols-4" style="animation-delay: 30ms" aria-label="Key metrics">
    <KpiCard
      v-for="k in status.kpis.value" :key="k.key" v-bind="k"
      :selected="status.focusKey.value === k.key" @select="status.focusKey.value = k.key" @go="go(k.to)"
    />
  </section>

  <section class="rise grid grid-cols-1 items-stretch gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]" style="animation-delay: 60ms">
    <AttentionQueue
      class="xl:order-2"
      :items="status.attentionItems.value" :set-aside="status.setAside.value"
      @act="act" @snooze="(i, ms) => status.snooze(i, ms)" @ack="status.acknowledge" @restore="status.restore" @apply="applyItem"
    />
    <FocusChart
      v-model="status.focusKey.value" class="xl:order-1"
      :metrics="status.focusMetrics.value" :rangeLabel="colony.rangeLabel.value" :rangeKey="colony.loadedRange.value || ''"
      :loading="!colony.loadedRange.value" :error="colony.historyError.value" @retry="colony.fetchHistory()"
    />
  </section>

  <RoomsOverview
    class="rise" style="animation-delay: 90ms" flagged-only
    :rooms="colony.rooms.value" :roomSeries="colony.roomSeries.value" :flags="status.roomFlags.value"
    @open="openRoom" @all="go('rooms')"
  />

  <section class="rise grid grid-cols-1 items-start gap-5 xl:grid-cols-2" style="animation-delay: 120ms">
    <Fold id="ov-limits" title="What limits GCL" :summary="summaries.limitSummary.value">
      <LimitingPanel :data="colony.scoped.value" @go="go" />
    </Fold>
    <Fold id="ov-forecast" title="Coming up" :summary="summaries.forecastSummary.value">
      <ForecastStrip :items="status.forecastList.value" @open-room="openRoom" @go="go" />
    </Fold>
  </section>
  <Fold v-if="status.changeList.value.length || status.unusualList.value.length" id="ov-changes" class="rise" title="What moved" :summary="summaries.changesSummary.value" folded>
    <ChangesStrip :changes="status.changeList.value" :unusual="status.unusualList.value" :since="status.seenPrev.value?.ts || null" @seen="status.markSeen" @open-room="openRoom" @go="go" />
  </Fold>
  <Fold v-if="colony.compareData.value" id="ov-week" class="rise" title="This week vs last" folded>
    <WeekCompare :compare="colony.compareData.value" />
  </Fold>
</template>

<script setup>
import KpiCard from '../components/KpiCard.vue';
import FocusChart from '../components/FocusChart.vue';
import AttentionQueue from '../components/AttentionQueue.vue';
import RoomsOverview from '../components/RoomsOverview.vue';
import StatusPill from '../components/StatusPill.vue';
import Fold from '../components/Fold.vue';
import LimitingPanel from '../components/LimitingPanel.vue';
import ForecastStrip from '../components/ForecastStrip.vue';
import ChangesStrip from '../components/ChangesStrip.vue';
import WeekCompare from '../components/WeekCompare.vue';
import { useColony } from '../composables/context.js';
import { useStrategyActions } from '../composables/useStrategyActions.js';
import { fmtInt, fmtTime } from '../lib/format.js';

const { colony, status, summaries, go, openRoom } = useColony();
const actions = useStrategyActions();

function act(item) {
  if (item.room) openRoom(item.room);
  else if (item.view) go(item.view);
}
function applyItem(item) {
  if (item.apply) actions.ask(item.apply.title, item.apply.changes, item.apply.apply);
}
</script>
