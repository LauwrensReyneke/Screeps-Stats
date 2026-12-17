<template>
  <!-- When things happen at the present rate, soonest first. -->
  <section v-if="items.length" class="card px-5 py-3.5">
    <header class="flex items-center gap-2">
      <font-awesome-icon :icon="faHourglassHalf" class="text-sm text-indigo-500" />
      <h2 class="text-[15px] font-bold text-slate-900">When</h2>
      <span class="text-xs text-slate-500">at the present rate; the dot is how steady that rate has been</span>
      <button v-if="items.length > LIMIT" type="button" class="ml-auto text-xs font-bold text-indigo-600 hover:text-indigo-800" @click="all = !all">
        {{ all ? 'Fewer' : `All ${items.length}` }}
      </button>
    </header>
    <ul class="mt-2.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      <li v-for="f in shown" :key="f.key">
        <button
          type="button"
          class="flex h-full w-full flex-col rounded-xl border px-3 py-2 text-left transition-colors hover:border-slate-300"
          :class="TONE[f.status].box"
          :title="`${f.label}: ${f.detail}. Confidence ${f.confidence}.`"
          @click="f.room ? $emit('open-room', f.room) : $emit('go', f.area)"
        >
          <span class="flex items-center gap-1.5 text-xs font-bold text-slate-600">
            <span class="size-1.5 shrink-0 rounded-full" :class="CONF[f.confidence]" :aria-label="`${f.confidence} confidence`"></span>
            <span class="truncate">{{ f.label }}</span>
          </span>
          <span class="mt-0.5 text-base font-extrabold tabular-nums" :class="TONE[f.status].fg">in {{ fmtDuration(f.inMs) }}</span>
          <span class="text-[11px] text-slate-500">{{ when(f.at) }}<span v-if="f.moved"> · <b :class="f.moved > 0 ? 'text-rose-600' : 'text-emerald-600'">{{ f.moved > 0 ? '+' : '−' }}{{ Math.abs(f.moved).toFixed(1) }}d</b></span></span>
          <span class="mt-0.5 line-clamp-2 text-[11px] text-slate-400">{{ f.detail }}</span>
        </button>
      </li>
    </ul>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue';
import { faHourglassHalf } from '@fortawesome/free-solid-svg-icons';
import { fmtDuration } from '../lib/format.js';

const props = defineProps({ items: { type: Array, default: () => [] } });
defineEmits(['open-room', 'go']);

const LIMIT = 5;
const all = ref(false);
const shown = computed(() => (all.value ? props.items : props.items.slice(0, LIMIT)));

const TONE = {
  critical: { box: 'border-rose-200 bg-rose-50/50', fg: 'text-rose-600' },
  warning: { box: 'border-amber-200 bg-amber-50/50', fg: 'text-amber-700' },
  good: { box: 'border-slate-200', fg: 'text-emerald-600' },
  neutral: { box: 'border-slate-200', fg: 'text-slate-900' },
};
const CONF = { high: 'bg-emerald-500', medium: 'bg-amber-500', low: 'bg-slate-400' };

function when(ts) {
  const d = new Date(ts);
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay ? `today ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    : d.toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
</script>
