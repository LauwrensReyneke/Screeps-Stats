<template>
  <header class="sticky top-0 z-40 border-b border-slate-200/70 bg-white/95 backdrop-blur-xl">
    <div class="mx-auto flex w-full max-w-[1400px] flex-wrap items-center justify-between gap-3 px-4 pt-3 sm:px-6">
      <div class="flex items-center gap-3">
        <div class="flex h-9 items-center rounded-xl bg-ink px-2.5 shadow-sm">
          <img :src="logo" alt="Screeps" class="h-5 w-auto" />
        </div>
        <div class="leading-tight">
          <h1 class="text-base font-extrabold tracking-tight text-slate-900">Colony</h1>
          <p class="text-xs font-medium text-slate-500">
            <span v-if="tick">Tick {{ fmtInt(tick) }}</span>
            <span v-if="shardCount"> · {{ shardCount }} shard{{ shardCount === 1 ? '' : 's' }}</span>
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2.5">
        <!-- range -->
        <RadioGroup :modelValue="range" @update:modelValue="$emit('update:range', $event)" class="flex rounded-lg bg-slate-100 p-0.5">
          <RadioGroupLabel class="sr-only">Time range</RadioGroupLabel>
          <RadioGroupOption v-for="opt in ranges" :key="opt.key" :value="opt.key" v-slot="{ checked }" as="template">
            <button
              type="button"
              class="rounded-md px-2.5 py-1 text-xs font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
              :class="checked ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'"
            >{{ opt.label }}</button>
          </RadioGroupOption>
        </RadioGroup>

        <!-- shard -->
        <Listbox v-if="shards.length > 1" :modelValue="shard" @update:modelValue="$emit('update:shard', $event)" as="div" class="relative">
          <ListboxButton class="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-slate-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300">
            <font-awesome-icon :icon="faLayerGroup" class="text-slate-400" />
            {{ shard === 'all' ? 'All shards' : shard }}
            <font-awesome-icon :icon="faChevronDown" class="text-[9px] text-slate-400" />
          </ListboxButton>
          <transition leave-active-class="transition duration-100" leave-from-class="opacity-100" leave-to-class="opacity-0">
            <ListboxOptions class="absolute right-0 z-30 mt-1 w-40 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 text-xs shadow-lg focus:outline-none">
              <ListboxOption v-for="opt in ['all', ...shards]" :key="opt" :value="opt" v-slot="{ active, selected }">
                <li class="flex cursor-pointer items-center justify-between px-3 py-1.5" :class="active ? 'bg-indigo-50 text-indigo-700' : 'text-slate-700'">
                  <span :class="selected ? 'font-bold' : 'font-medium'">{{ opt === 'all' ? 'All shards' : opt }}</span>
                  <font-awesome-icon v-if="selected" :icon="faCheck" class="text-indigo-500" />
                </li>
              </ListboxOption>
            </ListboxOptions>
          </transition>
        </Listbox>

        <!-- status -->
        <div class="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs">
          <span class="relative flex size-2">
            <span v-if="status === 'ok'" class="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60"></span>
            <span class="relative inline-flex size-2 rounded-full" :class="dotClass"></span>
          </span>
          <span class="font-bold text-slate-700">{{ statusLabel }}</span>
          <span v-if="updatedAgo !== null" class="tabular-nums text-slate-400">{{ updatedAgo }}</span>
        </div>

        <button
          type="button"
          class="flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-500 transition-colors hover:border-slate-300 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
          :aria-label="`Theme: ${themeLabel}. Click to change`"
          :title="`Theme: ${themeLabel}`"
          @click="cycleTheme"
        >
          <font-awesome-icon :icon="themeIcon" class="text-xs" />
          <span class="hidden sm:inline">{{ themeLabel }}</span>
        </button>

        <button
          type="button"
          class="flex size-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:border-slate-300 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
          aria-label="Refresh now"
          @click="$emit('refresh')"
        >
          <font-awesome-icon :icon="faRotateRight" :class="{ 'animate-spin': refreshing }" class="text-xs" />
        </button>
      </div>
    </div>

    <!-- Views -->
    <!-- Scrolls sideways on a narrow screen, never down, and shows no bar:
         overflow-x: auto turns overflow-y to auto too, and the underline 1px
         below the edge made the bar scroll (a scrollbar beside the tabs). -->
    <nav class="no-scrollbar mx-auto mt-2 flex w-full max-w-[1400px] gap-1 overflow-x-auto overflow-y-hidden px-4 sm:px-6" aria-label="Views">
      <button
        v-for="(v, i) in views" :key="v.key" type="button"
        class="relative flex shrink-0 items-center gap-2 px-3 pb-2.5 pt-1.5 text-sm font-bold transition-colors focus:outline-none focus-visible:text-indigo-600"
        :class="view === v.key ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'"
        :aria-current="view === v.key ? 'page' : undefined"
        :title="`${v.label} (${i + 1})${STATE_WORD[badges[v.key]?.level] ? ' · ' + STATE_WORD[badges[v.key].level] : ''}`"
        @click="$emit('update:view', v.key)"
      >
        <font-awesome-icon :icon="VIEW_ICONS[v.key]" class="text-xs" :class="view === v.key ? 'text-indigo-500' : 'text-slate-400'" />
        {{ v.label }}
        <!-- The view's state: a count when there are things to look at,
             otherwise a dot when it is not all good. -->
        <span
          v-if="badges[v.key]?.count"
          class="rounded-full px-1.5 text-[11px] font-bold tabular-nums"
          :class="badges[v.key].level === 'critical' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'"
        >{{ badges[v.key].count }}</span>
        <span
          v-else-if="DOT[badges[v.key]?.level]"
          class="size-2 rounded-full" :class="DOT[badges[v.key].level]"
          :aria-label="STATE_WORD[badges[v.key].level]"
        ></span>
        <span v-if="view === v.key" class="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-indigo-500"></span>
      </button>
    </nav>
  </header>
</template>

<script setup>
import { computed } from 'vue';
import { RadioGroup, RadioGroupLabel, RadioGroupOption, Listbox, ListboxButton, ListboxOptions, ListboxOption } from '@headlessui/vue';
import {
  faLayerGroup, faChevronDown, faCheck, faRotateRight, faCircleHalfStroke, faSun, faMoon,
  faHouse, faArrowTrendUp, faBolt, faMicrochip, faRulerCombined, faTableCells, faFire, faSliders,
} from '@fortawesome/free-solid-svg-icons';
import { themePref, cycleTheme } from '../lib/theme.js';
import logo from '../assets/screeps.svg';
import { fmtInt } from '../lib/format.js';

const props = defineProps({
  ranges: { type: Array, required: true },
  range: { type: String, required: true },
  shards: { type: Array, default: () => [] },
  shard: { type: String, default: 'all' },
  status: { type: String, default: 'loading' },
  updatedAgo: { type: String, default: null },
  tick: { type: Number, default: 0 },
  refreshing: { type: Boolean, default: false },
  views: { type: Array, default: () => [] },
  view: { type: String, default: 'overview' },
  badges: { type: Object, default: () => ({}) },
});
defineEmits(['update:range', 'update:shard', 'update:view', 'refresh']);

const VIEW_ICONS = { overview: faHouse, rooms: faTableCells, waste: faFire, controls: faSliders, growth: faArrowTrendUp, economy: faBolt, systems: faMicrochip, layout: faRulerCombined };
// Only states worth a glance get a dot.
const DOT = { warning: 'bg-amber-500', critical: 'bg-rose-500' };
const STATE_WORD = { warning: 'needs watching', critical: 'needs action' };
const themeLabel = computed(() => ({ system: 'Auto', light: 'Light', dark: 'Dark' }[themePref.value] || 'Auto'));
const themeIcon = computed(() => ({ system: faCircleHalfStroke, light: faSun, dark: faMoon }[themePref.value] || faCircleHalfStroke));

const shardCount = computed(() => props.shards.length);
const statusLabel = computed(() => ({ loading: 'Connecting', ok: 'Live', stale: 'Stale', error: 'Offline' }[props.status] || props.status));
const dotClass = computed(() => ({
  ok: 'bg-emerald-500', stale: 'bg-amber-500', error: 'bg-rose-500', loading: 'bg-sky-500 animate-pulse',
}[props.status] || 'bg-slate-400'));
</script>
