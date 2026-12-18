<template>
  <!-- What moved: since you last looked, and what is out of its usual range now. -->
  <section v-if="changes.length || unusual.length" class="card min-w-0">
    <div class="grid divide-slate-200" :class="changes.length && unusual.length ? 'lg:grid-cols-2 lg:divide-x' : ''">
      <div v-if="changes.length" class="min-w-0">
        <header class="flex items-center gap-3 border-b border-slate-200 px-5 py-3">
          <h2 class="text-[14px] font-medium text-slate-900">Since you last looked</h2>
          <span class="font-mono text-[11px] text-slate-500">{{ sinceText }}</span>
          <button type="button" class="ml-auto text-[12px] font-medium text-slate-500 hover:text-slate-900" @click="$emit('seen')">Mark as seen</button>
        </header>
        <ul class="px-2 py-1.5">
          <li v-for="(c, i) in changes.slice(0, 8)" :key="i">
            <button type="button" class="flex w-full items-center gap-2.5 rounded-md px-3 py-1.5 text-left text-[13px] hover:bg-slate-50 disabled:hover:bg-transparent"
              :disabled="!c.room && !c.view" @click="c.room ? $emit('open-room', c.room) : $emit('go', c.view)">
              <font-awesome-icon :icon="TONE[c.tone].icon" class="text-[11px]" :class="TONE[c.tone].fg" :aria-label="TONE[c.tone].word" />
              <span class="text-slate-700">{{ c.text }}</span>
            </button>
          </li>
          <li v-if="changes.length > 8" class="px-3 py-1 text-[12px] text-slate-400">and {{ changes.length - 8 }} more</li>
        </ul>
      </div>

      <div v-if="unusual.length" class="min-w-0">
        <header class="flex items-center gap-3 border-b border-slate-200 px-5 py-3">
          <h2 class="text-[14px] font-medium text-slate-900">Unusual now</h2>
          <span class="text-[12px] text-slate-500">latest points against the range</span>
        </header>
        <ul class="px-2 py-1.5">
          <li v-for="u in unusual.slice(0, 8)" :key="u.key">
            <button type="button" class="flex w-full items-center gap-2.5 rounded-md px-3 py-1.5 text-left text-[13px] hover:bg-slate-50"
              @click="u.room ? $emit('open-room', u.room) : $emit('go', u.area)">
              <font-awesome-icon :icon="u.direction === 'up' ? faArrowUp : faArrowDown" class="text-[10px]" :class="u.bad ? 'text-rose-500' : 'text-emerald-500'" :aria-label="u.bad ? 'worse' : 'better'" />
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
import { faArrowUp, faArrowDown, faCircleExclamation, faCircleCheck, faCircleInfo } from '@fortawesome/free-solid-svg-icons';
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
  bad: { icon: faCircleExclamation, fg: 'text-rose-500', word: 'worse' },
  good: { icon: faCircleCheck, fg: 'text-emerald-500', word: 'better' },
  info: { icon: faCircleInfo, fg: 'text-slate-400', word: 'note' },
};
</script>
