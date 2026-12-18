<template>
  <!-- What needs you, worst first: alerts, what is about to happen, and the
       setting changes the colony's state calls for. Each row goes straight to
       where it can be dealt with. Arrows or j / k move, Enter opens. -->
  <section class="card flex min-w-0 flex-col" aria-labelledby="queue-title">
    <header class="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-200 px-5 py-3">
      <h2 id="queue-title" class="text-[14px] font-medium text-slate-900">Needs attention</h2>
      <span class="text-[12px] text-slate-500">{{ items.length ? `${items.length} item${items.length === 1 ? '' : 's'}` : '' }}</span>
      <div v-if="filters.length > 1" role="tablist" aria-label="Filter by severity" class="ml-auto flex h-7 items-center rounded-md border border-slate-200 p-0.5">
        <button
          v-for="f in filters" :key="f.key" type="button" role="tab"
          class="h-full rounded-[4px] px-2 text-[12px] font-medium transition-colors"
          :class="filter === f.key ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:text-slate-900'"
          :aria-selected="filter === f.key"
          @click="filter = f.key"
        >{{ f.label }} <span class="text-slate-400">{{ f.count }}</span></button>
      </div>
    </header>

    <div v-if="loading" class="flex flex-col gap-3 px-5 py-4">
      <div v-for="i in 4" :key="i" class="flex items-center gap-3"><div class="skeleton h-5 w-12"></div><div class="skeleton h-4 flex-1"></div></div>
    </div>

    <div v-else-if="!items.length" class="flex flex-1 flex-col items-center justify-center gap-1 px-6 py-12 text-center">
      <font-awesome-icon :icon="faCircleCheck" class="text-[18px] text-emerald-500" />
      <p class="mt-1.5 text-[13px] font-medium text-slate-900">Nothing needs you</p>
      <p class="max-w-xs text-[12px] text-slate-500">No distressed rooms, no attacks, no decaying controllers, CPU within its target and no setting to change.</p>
    </div>

    <ul v-else ref="list" class="flex-1 divide-y divide-slate-200 overflow-y-auto" :class="expanded ? 'max-h-[640px]' : ''" @keydown="onKey">
      <li v-for="item in visible" :key="item.id">
        <button
          type="button"
          class="group flex w-full items-start gap-3 px-5 py-2.5 text-left transition-colors hover:bg-slate-50 focus:outline-none focus-visible:bg-slate-50 disabled:cursor-default disabled:hover:bg-transparent"
          :disabled="!item.action"
          @click="item.action && $emit('act', item)"
        >
          <StatusPill :level="item.level" :quiet="item.level === 'info'" class="mt-px w-[54px]" />
          <span class="min-w-0 flex-1">
            <span class="flex items-baseline gap-2">
              <span class="truncate text-[13px] font-medium text-slate-900">{{ item.title }}</span>
              <span v-if="item.when" class="shrink-0 font-mono text-[11px] text-slate-500">{{ item.when }}</span>
            </span>
            <span v-if="item.detail" class="mt-0.5 line-clamp-2 block text-[12px] text-slate-500">{{ item.detail }}</span>
          </span>
          <span
            v-if="item.action"
            class="mt-px inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-transparent px-1.5 py-0.5 text-[12px] font-medium text-slate-400 transition-colors group-hover:border-slate-200 group-hover:bg-white group-hover:text-slate-900 group-focus-visible:border-slate-200 group-focus-visible:text-slate-900"
          >{{ item.action }} <font-awesome-icon :icon="faArrowRight" class="text-[9px]" /></span>
        </button>
      </li>
    </ul>

    <footer v-if="filtered.length > LIMIT" class="border-t border-slate-200 px-5 py-2">
      <button type="button" class="text-[12px] font-medium text-slate-500 hover:text-slate-900" @click="expanded = !expanded">
        {{ expanded ? 'Show fewer' : `Show all ${filtered.length}` }}
      </button>
    </footer>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { faArrowRight, faCircleCheck } from '@fortawesome/free-solid-svg-icons';
import StatusPill from './StatusPill.vue';

const props = defineProps({
  // [{ id, level: critical|warning|info, title, detail?, when?, action?, ... }]
  items: { type: Array, default: () => [] },
  loading: { type: Boolean, default: false },
});
defineEmits(['act']);

const LIMIT = 7;
const filter = ref('all');
const expanded = ref(false);

const counts = computed(() => props.items.reduce((c, i) => { c[i.level] = (c[i.level] || 0) + 1; return c; }, {}));
const filters = computed(() => [
  { key: 'all', label: 'All', count: props.items.length },
  { key: 'critical', label: 'Act', count: counts.value.critical || 0 },
  { key: 'warning', label: 'Watch', count: counts.value.warning || 0 },
  { key: 'info', label: 'FYI', count: counts.value.info || 0 },
].filter((f) => f.key === 'all' || f.count));
// A filter whose items all cleared falls back to everything.
watch(filters, (fs) => { if (!fs.some((f) => f.key === filter.value)) filter.value = 'all'; });

const filtered = computed(() => (filter.value === 'all' ? props.items : props.items.filter((i) => i.level === filter.value)));
const visible = computed(() => (expanded.value ? filtered.value : filtered.value.slice(0, LIMIT)));

const list = ref(null);
function onKey(e) {
  const keys = { ArrowDown: 1, j: 1, ArrowUp: -1, k: -1 };
  const d = keys[e.key];
  if (!d || e.metaKey || e.ctrlKey || e.altKey) return;
  const buttons = [...(list.value?.querySelectorAll('button') || [])];
  const at = buttons.indexOf(document.activeElement);
  const next = buttons[Math.max(0, Math.min(buttons.length - 1, at + d))];
  if (next) { next.focus(); e.preventDefault(); e.stopPropagation(); }
}
</script>
