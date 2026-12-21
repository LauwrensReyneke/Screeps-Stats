<template>
  <!-- What needs you, worst first: alerts, what is about to happen, and the
       setting changes the colony's state calls for. Each row goes straight to
       where it can be dealt with, and can be dealt with here: a suggestion
       applied (through the confirm dialog), an item snoozed for a while or
       acknowledged until it changes. Set-aside items wait in their own list.
       Arrows or j / k move between rows, Enter opens. -->
  <section class="card flex min-w-0 flex-col" aria-labelledby="queue-title">
    <header class="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-200 px-5 py-3">
      <h2 id="queue-title" class="text-base font-medium text-slate-900">Needs attention</h2>
      <span class="text-xs text-slate-500">{{ items.length ? `${items.length} item${items.length === 1 ? '' : 's'}` : '' }}</span>
      <TabSwitch v-if="filters.length > 1" v-model="filter" class="ml-auto" label="Filter by severity" :tabs="filters" />
    </header>

    <div v-if="loading" class="flex flex-col gap-3 px-5 py-4" aria-busy="true">
      <div v-for="i in 4" :key="i" class="flex items-center gap-3"><div class="skeleton h-5 w-12"></div><div class="skeleton h-4 flex-1"></div></div>
    </div>

    <div v-else-if="!items.length" class="flex flex-1 flex-col items-center justify-center gap-1 px-6 py-12 text-center">
      <font-awesome-icon :icon="faCircleCheck" class="text-lg text-emerald-500" />
      <p class="mt-1.5 text-sm font-medium text-slate-900">Nothing needs you</p>
      <p class="max-w-xs text-xs text-slate-500">No distressed rooms, no attacks, no decaying controllers, CPU within its target and no setting to change{{ setAside.length ? ', apart from what you set aside' : '' }}.</p>
    </div>

    <ul v-else ref="list" class="flex-1 divide-y divide-slate-200 overflow-y-auto" :class="expanded ? 'max-h-[640px]' : ''" @keydown="onKey">
      <li v-for="item in visible" :key="item.id" class="group relative flex items-start gap-3 px-5 py-2.5 transition-colors hover:bg-slate-50 focus-within:bg-slate-50">
        <StatusPill :level="item.level" :quiet="item.level === 'info'" class="mt-px w-[54px]" />
        <button
          type="button" data-row
          class="min-w-0 flex-1 text-left focus:outline-none disabled:cursor-default"
          :disabled="!item.action" :aria-label="`${item.title}${item.detail ? `: ${item.detail}` : ''}${item.action ? `. ${item.action}` : ''}`"
          @click="item.action && $emit('act', item)"
        >
          <span class="flex items-baseline gap-2">
            <span class="truncate text-sm font-medium text-slate-900" :title="item.title">{{ item.title }}</span>
            <span v-if="item.when" class="shrink-0 font-mono text-2xs text-slate-500">{{ item.when }}</span>
          </span>
          <span v-if="item.detail" class="mt-0.5 line-clamp-2 block text-xs text-slate-500">{{ item.detail }}</span>
        </button>
        <!-- Deal with it here: apply a suggestion, snooze, acknowledge. -->
        <span class="flex shrink-0 items-center gap-1">
          <button v-if="item.apply" type="button" class="btn-outline h-6 px-2 text-2xs" @click="$emit('apply', item)">Apply…</button>
          <Menu as="span" class="relative">
            <MenuButton class="reveal btn-icon size-6" :aria-label="`Set aside: ${item.title}`" title="Snooze or acknowledge">
              <font-awesome-icon :icon="faEllipsis" class="text-2xs" />
            </MenuButton>
            <transition leave-active-class="transition duration-75" leave-to-class="opacity-0">
              <MenuItems class="overlay absolute right-0 z-30 mt-1 w-44 rounded-lg p-1 text-xs focus:outline-none">
                <MenuItem v-for="s in SNOOZE" :key="s.ms" v-slot="{ active }">
                  <button type="button" class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left" :class="active ? 'bg-slate-100 text-slate-900' : 'text-slate-700'" @click="$emit('snooze', item, s.ms)">
                    <font-awesome-icon :icon="faClock" class="w-3 text-2xs text-slate-400" />Snooze {{ s.label }}
                  </button>
                </MenuItem>
                <MenuItem v-slot="{ active }">
                  <button type="button" class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left" :class="active ? 'bg-slate-100 text-slate-900' : 'text-slate-700'" @click="$emit('ack', item)">
                    <font-awesome-icon :icon="faCheck" class="w-3 text-2xs text-slate-400" />Acknowledge
                  </button>
                </MenuItem>
                <p class="px-2 pb-1 pt-1.5 text-2xs leading-snug text-slate-400">Acknowledged items come back if they get worse.</p>
              </MenuItems>
            </transition>
          </Menu>
          <span v-if="item.action" class="reveal hidden items-center gap-1 whitespace-nowrap text-xs font-medium text-slate-500 sm:inline-flex" aria-hidden="true">
            {{ item.action }} <font-awesome-icon :icon="faArrowRight" class="text-[9px]" />
          </span>
        </span>
      </li>
    </ul>

    <footer v-if="filtered.length > LIMIT || setAside.length" class="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-200 px-5 py-2">
      <button v-if="filtered.length > LIMIT" type="button" class="text-xs font-medium text-slate-500 hover:text-slate-900" @click="expanded = !expanded">
        {{ expanded ? 'Show fewer' : `Show all ${filtered.length}` }}
      </button>
      <button v-if="setAside.length" type="button" class="text-xs font-medium text-slate-500 hover:text-slate-900" :aria-expanded="showAside" @click="showAside = !showAside">
        {{ showAside ? 'Hide' : 'Show' }} set aside ({{ setAside.length }})
      </button>
    </footer>
    <ul v-if="showAside && setAside.length" class="divide-y divide-slate-200 border-t border-slate-200 bg-slate-50/50">
      <li v-for="item in setAside" :key="item.id" class="flex items-center gap-3 px-5 py-2 text-xs">
        <StatusPill :level="item.level" quiet class="w-[54px]" />
        <span class="min-w-0 flex-1 truncate text-slate-600">{{ item.title }}</span>
        <span class="shrink-0 text-slate-400">{{ item.triage.kind === 'snoozed' ? `until ${fmtTime(item.triage.until)}` : 'acknowledged' }}</span>
        <button type="button" class="shrink-0 font-medium text-slate-500 hover:text-slate-900" @click="$emit('restore', item)">Restore</button>
      </li>
    </ul>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { Menu, MenuButton, MenuItems, MenuItem } from '@headlessui/vue';
import { faArrowRight, faCircleCheck, faEllipsis, faClock, faCheck } from '@fortawesome/free-solid-svg-icons';
import StatusPill from './StatusPill.vue';
import TabSwitch from './TabSwitch.vue';
import { fmtTime } from '../lib/format.js';

const props = defineProps({
  // [{ id, level: critical|warning|info, title, detail?, when?, action?, apply? }]
  items: { type: Array, default: () => [] },
  // Snoozed or acknowledged: [{ ...item, triage: { kind, until? } }]
  setAside: { type: Array, default: () => [] },
  loading: { type: Boolean, default: false },
});
defineEmits(['act', 'apply', 'snooze', 'ack', 'restore']);

const LIMIT = 7;
const SNOOZE = [
  { label: 'for an hour', ms: 3_600_000 },
  { label: 'for 4 hours', ms: 4 * 3_600_000 },
  { label: 'for a day', ms: 24 * 3_600_000 },
];
const filter = ref('all');
const expanded = ref(false);
const showAside = ref(false);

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
  const rows = [...(list.value?.querySelectorAll('button[data-row]') || [])];
  const at = rows.findIndex((b) => b.closest('li')?.contains(document.activeElement));
  const next = rows[Math.max(0, Math.min(rows.length - 1, at + d))];
  if (next) { next.focus(); e.preventDefault(); e.stopPropagation(); }
}
</script>
