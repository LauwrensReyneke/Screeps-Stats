<template>
  <!-- Every view on one page: its verdict, its numbers, its trend and its
       biggest issue. Open a view only when its card says to. -->
  <section>
    <header class="mb-2 flex items-baseline gap-2 px-1">
      <h2 class="text-[15px] font-bold text-slate-900">Every area</h2>
      <span class="text-xs text-slate-500">each view at a glance; select one to open it</span>
    </header>
    <ul class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <li v-for="c in cards" :key="c.key">
        <div class="card group relative flex h-full flex-col overflow-hidden">
          <span class="absolute inset-x-0 top-0 h-1" :class="STATE[c.status].stripe"></span>
          <button type="button" class="flex flex-1 flex-col px-4 pb-2 pt-3.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-300" @click="$emit('go', c.key)">
            <span class="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              <font-awesome-icon :icon="c.icon" class="text-[11px] text-slate-400" />{{ c.label }}
              <span v-if="STATE[c.status].word" class="ml-auto inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold" :class="STATE[c.status].chip">
                <font-awesome-icon :icon="STATE[c.status].icon" class="text-[9px]" />{{ STATE[c.status].word }}
              </span>
            </span>
            <span class="mt-1.5 line-clamp-2 text-sm font-extrabold leading-snug text-slate-900">{{ c.headline }}</span>
            <span class="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
              <span v-for="s in c.stats" :key="s.label" class="min-w-0">
                <span class="block truncate text-[10px] font-bold uppercase tracking-wide text-slate-400">{{ s.label }}</span>
                <span class="block truncate text-sm font-bold tabular-nums text-slate-800">{{ s.value }}</span>
              </span>
            </span>
            <svg v-if="c.spark" viewBox="0 0 100 24" preserveAspectRatio="none" class="mt-2 h-7 w-full" aria-hidden="true">
              <polyline :points="c.spark.fill" class="fill-indigo-500/10 stroke-none" />
              <polyline :points="c.spark.line" fill="none" stroke-width="1.5" vector-effect="non-scaling-stroke" stroke-linejoin="round" :class="STATE[c.status].line" />
            </svg>
            <span v-if="c.spark?.label" class="text-[10px] text-slate-400">{{ c.spark.label }}</span>
          </button>
          <button
            v-if="c.issue" type="button"
            class="flex items-center gap-1.5 border-t border-slate-100 px-4 py-2 text-left text-xs text-slate-600 hover:bg-slate-50"
            :title="c.issue.text" @click="$emit('go', c.key, c.issue.section)"
          >
            <font-awesome-icon :icon="faArrowRight" class="shrink-0 text-[9px] text-indigo-500" />
            <span class="truncate">{{ c.issue.text }}</span>
          </button>
        </div>
      </li>
    </ul>
  </section>
</template>

<script setup>
import { faArrowRight, faCircleCheck, faTriangleExclamation, faCircleExclamation } from '@fortawesome/free-solid-svg-icons';

defineProps({
  // [{ key, label, icon, status, headline, stats: [{ label, value }], spark: { line, fill, label }, issue: { text, section } }]
  cards: { type: Array, default: () => [] },
});
defineEmits(['go']);

const STATE = {
  neutral: { stripe: 'bg-indigo-400/60', chip: '', word: '', icon: null, line: 'stroke-indigo-500' },
  good: { stripe: 'bg-emerald-500', chip: 'bg-emerald-100 text-emerald-700', word: 'OK', icon: faCircleCheck, line: 'stroke-emerald-500' },
  warning: { stripe: 'bg-amber-500', chip: 'bg-amber-100 text-amber-700', word: 'Watch', icon: faTriangleExclamation, line: 'stroke-amber-500' },
  critical: { stripe: 'bg-rose-500', chip: 'bg-rose-100 text-rose-700', word: 'Act', icon: faCircleExclamation, line: 'stroke-rose-500' },
};
</script>
