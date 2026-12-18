<template>
  <!-- This week against the last: did the colony get better? Each figure
       with its change: an arrow and the figure, green when better. -->
  <section v-if="report && report.rows.length" class="card min-w-0">
    <header class="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-slate-200 px-5 py-3">
      <h2 class="text-[14px] font-medium text-slate-900">This week vs last</h2>
      <span class="text-[12px] text-slate-500">the last {{ report.days }} days against the {{ report.days }} before</span>
      <span class="ml-auto text-[12px]" :class="thin ? 'font-medium text-amber-700' : 'text-slate-400'" title="Rates come only from recorded stretches: the history records while the API server runs.">
        {{ Math.round(report.coverage.cur * 100) }}% / {{ Math.round(report.coverage.prev * 100) }}% recorded{{ thin ? ': a sample, read with care' : '' }}
      </span>
    </header>
    <dl class="grid grid-cols-2 gap-px bg-slate-200 sm:grid-cols-3 lg:grid-cols-5">
      <div v-for="r in report.rows" :key="r.key" class="bg-white px-5 py-3">
        <dt class="truncate text-[12px] text-slate-500">{{ r.label }}</dt>
        <dd class="mt-1 flex items-baseline gap-2">
          <span class="text-[17px] font-semibold tracking-tight text-slate-900">{{ r.text }}</span>
          <span v-if="r.deltaText" class="inline-flex items-center gap-0.5 text-[12px] font-medium" :class="TONE[r.status]">
            <font-awesome-icon :icon="r.delta > 0 ? faArrowUp : r.delta < 0 ? faArrowDown : faMinus" class="text-[8px]" />{{ r.deltaText }}
          </span>
        </dd>
        <dd class="text-[11px] text-slate-500">last week {{ r.prevText }}</dd>
      </div>
    </dl>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { faArrowUp, faArrowDown, faMinus } from '@fortawesome/free-solid-svg-icons';
import { compareRows, THIN } from '../lib/compare.js';

const props = defineProps({ compare: { type: Object, default: null } });

const TONE = { good: 'text-emerald-600', warning: 'text-rose-600', neutral: 'text-slate-500' };
const report = computed(() => compareRows(props.compare));
const thin = computed(() => report.value && Math.min(report.value.coverage.cur, report.value.coverage.prev) < THIN);
</script>
