<template>
  <!-- This week against the last: did the colony get better? Each figure
       with its change, green when better, amber when worse. -->
  <section v-if="report && report.rows.length" class="card px-5 py-4">
    <header class="flex flex-wrap items-baseline gap-2">
      <font-awesome-icon :icon="faCalendarWeek" class="text-sm text-indigo-500" />
      <h2 class="text-[15px] font-bold text-slate-900">This week vs last</h2>
      <span class="text-xs text-slate-500">the last {{ report.days }} days against the {{ report.days }} before</span>
      <span class="ml-auto text-xs" :class="thin ? 'font-bold text-amber-700' : 'text-slate-400'" :title="'Rates come only from recorded stretches: the history records while the API server runs.'">
        recorded {{ Math.round(report.coverage.cur * 100) }}% and {{ Math.round(report.coverage.prev * 100) }}% of each{{ thin ? ': a sample, read with care' : '' }}
      </span>
    </header>
    <div class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      <div v-for="r in report.rows" :key="r.key" class="rounded-lg bg-slate-50 px-3 py-2">
        <p class="truncate text-[11px] font-bold uppercase tracking-wide text-slate-400">{{ r.label }}</p>
        <p class="mt-0.5 flex items-baseline gap-2">
          <span class="text-lg font-extrabold tabular-nums text-slate-900">{{ r.text }}</span>
          <span v-if="r.deltaText" class="inline-flex items-center gap-0.5 rounded-full px-1.5 text-[11px] font-bold tabular-nums" :class="CHIP[r.status]">
            <font-awesome-icon :icon="r.delta > 0 ? faArrowUp : r.delta < 0 ? faArrowDown : faMinus" class="text-[8px]" />{{ r.deltaText }}
          </span>
        </p>
        <p class="text-[11px] tabular-nums text-slate-500">last week {{ r.prevText }}</p>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { faCalendarWeek, faArrowUp, faArrowDown, faMinus } from '@fortawesome/free-solid-svg-icons';
import { compareRows, THIN } from '../lib/compare.js';

const props = defineProps({ compare: { type: Object, default: null } });

const CHIP = { good: 'bg-emerald-100 text-emerald-700', warning: 'bg-amber-100 text-amber-800', neutral: 'bg-slate-200 text-slate-600' };
const report = computed(() => compareRows(props.compare));
const thin = computed(() => report.value && Math.min(report.value.coverage.cur, report.value.coverage.prev) < THIN);
</script>
