<template>
  <!-- What moved: since you last looked, and what is out of its usual range now. -->
  <section v-if="changes.length || unusual.length" class="card px-5 py-3.5">
    <div class="grid gap-x-8 gap-y-3" :class="changes.length && unusual.length ? 'lg:grid-cols-2' : ''">
      <div v-if="changes.length">
        <header class="flex items-center gap-2">
          <font-awesome-icon :icon="faClockRotateLeft" class="text-sm text-indigo-500" />
          <h2 class="text-[15px] font-bold text-slate-900">Since you last looked</h2>
          <span class="text-xs text-slate-500">{{ sinceText }}</span>
          <button type="button" class="ml-auto text-xs font-bold text-indigo-600 hover:text-indigo-800" @click="$emit('seen')">Mark as seen</button>
        </header>
        <ul class="mt-2 flex flex-col gap-1">
          <li v-for="(c, i) in changes.slice(0, 8)" :key="i">
            <button type="button" class="flex w-full items-center gap-2 rounded-md px-1.5 py-0.5 text-left text-sm hover:bg-slate-50 disabled:hover:bg-transparent"
              :disabled="!c.room && !c.view" @click="c.room ? $emit('open-room', c.room) : $emit('go', c.view)">
              <font-awesome-icon :icon="TONE[c.tone].icon" class="text-xs" :class="TONE[c.tone].fg" />
              <span class="text-slate-700">{{ c.text }}</span>
            </button>
          </li>
          <li v-if="changes.length > 8" class="px-1.5 text-xs text-slate-400">and {{ changes.length - 8 }} more</li>
        </ul>
      </div>

      <div v-if="unusual.length">
        <header class="flex items-center gap-2">
          <font-awesome-icon :icon="faWaveSquare" class="text-sm text-indigo-500" />
          <h2 class="text-[15px] font-bold text-slate-900">Unusual now</h2>
          <span class="text-xs text-slate-500">the last few points against the rest of the range</span>
        </header>
        <ul class="mt-2 flex flex-col gap-1">
          <li v-for="u in unusual.slice(0, 8)" :key="u.key">
            <button type="button" class="flex w-full items-center gap-2 rounded-md px-1.5 py-0.5 text-left text-sm hover:bg-slate-50"
              @click="u.room ? $emit('open-room', u.room) : $emit('go', u.area)">
              <font-awesome-icon :icon="u.direction === 'up' ? faArrowTrendUp : faArrowTrendDown" class="text-xs" :class="u.bad ? 'text-rose-500' : 'text-emerald-500'" />
              <span class="text-slate-700">{{ u.text }}</span>
            </button>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import {
  faClockRotateLeft, faWaveSquare, faArrowTrendUp, faArrowTrendDown, faCircleExclamation, faCircleCheck, faCircleInfo,
} from '@fortawesome/free-solid-svg-icons';
import { fmtDuration } from '../lib/format.js';

const props = defineProps({
  changes: { type: Array, default: () => [] },
  unusual: { type: Array, default: () => [] },
  // When the comparison snapshot was taken.
  since: { type: Number, default: null },
});
defineEmits(['seen', 'open-room', 'go']);

const sinceText = computed(() => (props.since ? `${fmtDuration(Date.now() - props.since)} ago` : ''));

const TONE = {
  bad: { icon: faCircleExclamation, fg: 'text-rose-500' },
  good: { icon: faCircleCheck, fg: 'text-emerald-500' },
  info: { icon: faCircleInfo, fg: 'text-sky-500' },
};
</script>
