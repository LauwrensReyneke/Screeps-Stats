<template>
  <!-- When things happen at the present rate, soonest first. -->
  <section v-if="items.length" class="card min-w-0">
    <header class="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-200 px-5 py-3">
      <h2 class="text-base font-medium text-slate-900">Coming up</h2>
      <span class="text-xs text-slate-500">at the present rate</span>
      <button v-if="items.length > LIMIT" type="button" class="ml-auto text-xs font-medium text-slate-500 hover:text-slate-900" @click="all = !all">
        {{ all ? 'Fewer' : `All ${items.length}` }}
      </button>
    </header>
    <ul class="divide-y divide-slate-200">
      <li v-for="f in shown" :key="f.key">
        <button
          type="button"
          class="grid w-full grid-cols-[1fr_auto] items-baseline gap-x-4 px-5 py-2.5 text-left transition-colors hover:bg-slate-50"
          :title="`${f.label}: ${f.detail}. Confidence ${f.confidence}.`"
          @click="f.room ? $emit('open-room', f.room) : $emit('go', f.area)"
        >
          <span class="min-w-0">
            <span class="flex items-center gap-2">
              <span class="truncate text-sm text-slate-900">{{ f.label }}</span>
              <StatusPill v-if="f.status === 'critical' || f.status === 'warning'" :level="f.status" quiet />
            </span>
            <span class="mt-0.5 block truncate text-xs text-slate-500">{{ f.detail }}</span>
          </span>
          <span class="text-right">
            <span class="block text-sm font-medium text-slate-900">in {{ fmtDuration(f.inMs) }}</span>
            <span class="block font-mono text-2xs text-slate-500">
              {{ when(f.at) }}<span v-if="f.moved"> · {{ f.moved > 0 ? 'later' : 'sooner' }} {{ Math.abs(f.moved).toFixed(1) }}d</span>
            </span>
            <span class="block text-2xs text-slate-400">{{ f.confidence }} confidence</span>
          </span>
        </button>
      </li>
    </ul>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue';
import StatusPill from './StatusPill.vue';
import { fmtDuration, LOCALE } from '../lib/format.js';

const props = defineProps({ items: { type: Array, default: () => [] } });
defineEmits(['open-room', 'go']);

const LIMIT = 5;
const all = ref(false);
const shown = computed(() => (all.value ? props.items : props.items.slice(0, LIMIT)));

function when(ts) {
  const d = new Date(ts);
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay ? `today ${d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`
    : d.toLocaleString(LOCALE, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
}
</script>
