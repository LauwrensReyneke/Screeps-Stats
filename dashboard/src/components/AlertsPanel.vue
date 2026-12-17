<template>
  <!-- The verdict: the first thing on the Overview. One line when all is well;
       otherwise each item says what is wrong and goes where it can be seen. -->
  <section class="card overflow-hidden" :class="tone.ring">
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3" :class="tone.head">
      <span class="flex size-7 shrink-0 items-center justify-center rounded-full" :class="tone.iconBox">
        <font-awesome-icon :icon="tone.icon" class="text-sm" :class="tone.fg" />
      </span>
      <h2 class="text-[15px] font-extrabold text-slate-900">{{ headline }}</h2>
      <span v-if="counts.critical" class="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700">{{ counts.critical }} critical</span>
      <span v-if="counts.warning" class="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-700">{{ counts.warning }} warning</span>
      <span v-if="counts.info" class="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-700">{{ counts.info }} FYI</span>
      <p v-if="!alerts.length" class="text-sm text-slate-500">No distressed rooms, no attacks, no decaying controllers, CPU within its target.</p>
      <button
        v-if="alerts.length > COLLAPSED"
        type="button"
        class="ml-auto text-xs font-bold text-indigo-600 hover:text-indigo-800"
        @click="expanded = !expanded"
      >{{ expanded ? 'Show less' : `Show all ${alerts.length}` }}</button>
    </div>

    <ul v-if="alerts.length" class="grid gap-px border-t border-slate-200/70 bg-slate-200/70 md:grid-cols-2 xl:grid-cols-3">
      <li v-for="(a, i) in visible" :key="i" class="bg-white">
        <button
          type="button"
          class="group flex h-full w-full items-start gap-2.5 px-5 py-2.5 text-left transition-colors enabled:hover:bg-slate-50 focus:outline-none focus-visible:bg-slate-50"
          :disabled="!a.room && !a.view"
          @click="go(a)"
        >
          <font-awesome-icon :icon="STYLE[a.level].icon" class="mt-0.5 text-sm" :class="STYLE[a.level].fg" />
          <span class="min-w-0 flex-1">
            <span class="block text-sm font-bold text-slate-900">{{ a.title }}</span>
            <span class="block text-xs text-slate-500">{{ a.detail }}</span>
          </span>
          <span v-if="a.room || a.view" class="mt-0.5 shrink-0 whitespace-nowrap text-[11px] font-bold text-slate-400 group-hover:text-indigo-600">
            {{ a.room ? 'Room' : VIEW_LABEL[a.view] || 'Open' }}
            <font-awesome-icon :icon="faArrowRight" class="ml-0.5 text-[9px]" />
          </span>
        </button>
      </li>
      <!-- Fill the last row so the grid lines don't show through. -->
      <li v-for="n in filler.xl" :key="`x${n}`" class="hidden bg-white xl:block"></li>
      <li v-if="filler.md" class="hidden bg-white md:block xl:hidden"></li>
    </ul>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue';
import {
  faCircleCheck, faCircleExclamation, faTriangleExclamation, faCircleInfo, faArrowRight,
} from '@fortawesome/free-solid-svg-icons';

const props = defineProps({ alerts: { type: Array, default: () => [] } });
const emit = defineEmits(['open-room', 'go']);

const COLLAPSED = 6;
const expanded = ref(false);
const visible = computed(() => (expanded.value ? props.alerts : props.alerts.slice(0, COLLAPSED)));
const filler = computed(() => ({ xl: (3 - (visible.value.length % 3)) % 3, md: visible.value.length % 2 }));
const counts = computed(() => props.alerts.reduce((c, a) => { c[a.level] = (c[a.level] || 0) + 1; return c; }, {}));

const VIEW_LABEL = { growth: 'Growth', economy: 'Economy', systems: 'Systems', rooms: 'Rooms', layout: 'Layout', waste: 'Waste', controls: 'Controls' };

const actionable = computed(() => (counts.value.critical || 0) + (counts.value.warning || 0));
const headline = computed(() => {
  if (!props.alerts.length) return 'All clear';
  if (!actionable.value) return 'Nothing needs you';
  return `${actionable.value} thing${actionable.value === 1 ? '' : 's'} need${actionable.value === 1 ? 's' : ''} you`;
});

const tone = computed(() => {
  if (counts.value.critical) return { icon: faCircleExclamation, fg: 'text-rose-600', iconBox: 'bg-rose-100', head: 'bg-rose-50/60', ring: '!border-rose-200' };
  if (counts.value.warning) return { icon: faTriangleExclamation, fg: 'text-amber-600', iconBox: 'bg-amber-100', head: 'bg-amber-50/50', ring: '!border-amber-200' };
  return { icon: faCircleCheck, fg: 'text-emerald-600', iconBox: 'bg-emerald-100', head: '', ring: '' };
});

function go(a) {
  if (a.room) emit('open-room', a.room);
  else if (a.view) emit('go', a.view);
}

const STYLE = {
  critical: { fg: 'text-rose-500', icon: faCircleExclamation },
  warning: { fg: 'text-amber-500', icon: faTriangleExclamation },
  info: { fg: 'text-sky-500', icon: faCircleInfo },
};
</script>
