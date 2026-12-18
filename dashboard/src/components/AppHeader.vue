<template>
  <header class="sticky top-0 z-40 border-b border-slate-200 bg-canvas/85 backdrop-blur-md supports-[backdrop-filter]:bg-canvas/75">
    <!-- Context, the global filters and the one primary action. -->
    <div class="mx-auto flex min-h-14 w-full max-w-[1400px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 sm:px-8">
      <div class="flex min-w-0 items-center gap-2.5">
        <span class="flex size-7 shrink-0 items-center justify-center rounded-md bg-ink ring-1 ring-inset ring-white/10">
          <img :src="logo" alt="" class="h-3.5 w-auto" />
        </span>
        <span class="text-[14px] font-semibold tracking-tight text-slate-900">Colony</span>
        <span class="text-slate-300" aria-hidden="true">/</span>
        <span class="truncate text-[14px] text-slate-500">{{ currentLabel }}</span>
      </div>

      <div class="ml-auto flex flex-wrap items-center gap-2">
        <!-- Live state: a dot and a word, the tick on hover. -->
        <span
          class="hidden items-center gap-1.5 pr-1 text-[12px] text-slate-500 md:inline-flex"
          :title="tick ? `Game tick ${fmtInt(tick)}${shardCount ? ` · ${shardCount} shard${shardCount === 1 ? '' : 's'}` : ''}` : ''"
        >
          <span class="size-1.5 rounded-full" :class="dotClass"></span>
          <span class="font-medium text-slate-700">{{ statusLabel }}</span>
          <span v-if="updatedAgo !== null" class="font-mono text-[11px] text-slate-400">{{ updatedAgo }}</span>
        </span>

        <!-- Command bar trigger. -->
        <button
          type="button"
          class="btn-outline hidden w-56 justify-between font-normal text-slate-400 lg:inline-flex"
          aria-label="Search or jump to (Cmd K)"
          @click="$emit('search')"
        >
          <span class="inline-flex items-center gap-2"><font-awesome-icon :icon="faMagnifyingGlass" class="text-[11px]" />Search or jump to…</span>
          <kbd class="kbd">⌘K</kbd>
        </button>
        <button type="button" class="btn-icon lg:hidden" aria-label="Search (Cmd K)" @click="$emit('search')">
          <font-awesome-icon :icon="faMagnifyingGlass" class="text-[12px]" />
        </button>

        <!-- Range -->
        <RadioGroup :modelValue="range" class="flex h-8 items-center rounded-md border border-slate-200 bg-white p-0.5" @update:modelValue="$emit('update:range', $event)">
          <RadioGroupLabel class="sr-only">Time range</RadioGroupLabel>
          <RadioGroupOption v-for="opt in ranges" :key="opt.key" v-slot="{ checked }" :value="opt.key" as="template">
            <button
              type="button"
              class="h-full rounded-[5px] px-2 text-[12px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
              :class="checked ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:text-slate-900'"
            >{{ opt.label }}</button>
          </RadioGroupOption>
        </RadioGroup>

        <!-- Shard -->
        <Listbox v-if="shards.length > 1" :modelValue="shard" as="div" class="relative" @update:modelValue="$emit('update:shard', $event)">
          <ListboxButton class="btn-outline">
            <span class="font-mono text-[12px]">{{ shard === 'all' ? 'All shards' : shard }}</span>
            <font-awesome-icon :icon="faChevronDown" class="text-[9px] text-slate-400" />
          </ListboxButton>
          <transition leave-active-class="transition duration-100" leave-from-class="opacity-100" leave-to-class="opacity-0">
            <ListboxOptions class="overlay absolute right-0 z-30 mt-1 w-40 overflow-hidden rounded-lg p-1 text-[13px] focus:outline-none">
              <ListboxOption v-for="opt in ['all', ...shards]" :key="opt" v-slot="{ active, selected }" :value="opt">
                <li class="flex cursor-pointer items-center justify-between rounded-md px-2 py-1.5" :class="active ? 'bg-slate-100 text-slate-900' : 'text-slate-700'">
                  <span class="font-mono text-[12px]">{{ opt === 'all' ? 'All shards' : opt }}</span>
                  <font-awesome-icon v-if="selected" :icon="faCheck" class="text-[11px] text-slate-500" />
                </li>
              </ListboxOption>
            </ListboxOptions>
          </transition>
        </Listbox>

        <span class="mx-0.5 hidden h-5 w-px bg-slate-200 sm:block" aria-hidden="true"></span>

        <button
          v-if="notify !== 'unsupported'"
          type="button" class="btn-icon hidden sm:inline-flex"
          :class="notify === 'on' ? 'text-slate-900' : ''"
          :aria-label="NOTIFY_TITLE[notify]" :title="NOTIFY_TITLE[notify]" :aria-pressed="notify === 'on'"
          @click="$emit('notify')"
        >
          <font-awesome-icon :icon="notify === 'on' ? faBell : faBellSlash" class="text-[12px]" />
        </button>
        <button type="button" class="btn-icon" :aria-label="`Theme: ${themeLabel}. Click to change`" :title="`Theme: ${themeLabel}`" @click="cycleTheme">
          <font-awesome-icon :icon="themeIcon" class="text-[12px]" />
        </button>

        <button type="button" class="btn-primary px-2.5 sm:px-3" :disabled="refreshing" aria-label="Refresh" aria-keyshortcuts="R" @click="$emit('refresh')">
          <font-awesome-icon :icon="faRotateRight" class="text-[11px]" :class="{ 'animate-spin': refreshing }" />
          <span class="hidden sm:inline">Refresh</span>
        </button>
      </div>
    </div>

    <!-- Views. Scrolls sideways on a narrow screen and never shows a bar. -->
    <nav class="no-scrollbar mx-auto flex w-full max-w-[1400px] gap-5 overflow-x-auto overflow-y-hidden px-4 sm:px-8" aria-label="Views">
      <button
        v-for="(v, i) in views" :key="v.key" type="button"
        class="relative flex h-10 shrink-0 items-center gap-1.5 text-[13px] font-medium transition-colors focus:outline-none focus-visible:text-slate-900"
        :class="view === v.key ? 'text-slate-900' : 'text-slate-500 hover:text-slate-900'"
        :aria-current="view === v.key ? 'page' : undefined"
        :aria-describedby="peek && peek.key === v.key ? 'tab-peek' : undefined"
        :aria-keyshortcuts="String(i + 1)"
        @click="peekOff(); $emit('update:view', v.key)"
        @mouseenter="(e) => peekSoon(v, i, e.currentTarget)" @mouseleave="peekOff"
        @focus="(e) => peekSoon(v, i, e.currentTarget, 0)" @blur="peekOff"
      >
        {{ v.label }}
        <!-- A count when there are things to look at, else a dot when not OK. -->
        <span
          v-if="badges[v.key]?.count"
          class="min-w-[18px] rounded-full px-1.5 text-center text-[11px] font-medium leading-[18px]"
          :class="badges[v.key].level === 'critical' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'"
          :aria-label="`${badges[v.key].count} ${STATE_WORD[badges[v.key].level] || ''}`"
        >{{ badges[v.key].count }}</span>
        <span
          v-else-if="DOT[badges[v.key]?.level]"
          class="size-1.5 rounded-full" :class="DOT[badges[v.key].level]"
          :aria-label="STATE_WORD[badges[v.key].level]"
        ></span>
        <span v-if="view === v.key" class="absolute inset-x-0 -bottom-px h-[1.5px] bg-slate-900"></span>
      </button>
    </nav>

    <!-- A view's verdict on hover, without opening it. -->
    <Transition enter-active-class="transition duration-100" enter-from-class="opacity-0 -translate-y-0.5" leave-active-class="transition duration-75" leave-to-class="opacity-0">
      <div
        v-if="peek && previews[peek.key]" id="tab-peek" role="tooltip"
        class="overlay pointer-events-none fixed z-50 w-80 rounded-lg p-3"
        :style="{ left: `${peek.x}px`, top: `${peek.y}px` }"
      >
        <p class="flex items-center gap-2 text-[12px] text-slate-500">
          {{ peek.label }} <kbd class="kbd">{{ peek.n }}</kbd>
          <StatusPill v-if="previews[peek.key].status !== 'good'" class="ml-auto" :level="previews[peek.key].status" />
        </p>
        <p class="mt-1.5 text-[13px] font-medium leading-snug text-slate-900">{{ previews[peek.key].headline }}</p>
        <p v-if="previews[peek.key].detail" class="mt-0.5 line-clamp-3 text-[12px] text-slate-500">{{ previews[peek.key].detail }}</p>
        <dl v-if="previews[peek.key].stats?.length" class="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-slate-200 pt-2.5">
          <div v-for="st in previews[peek.key].stats" :key="st.label" class="min-w-0">
            <dt class="truncate text-[11px] text-slate-500">{{ st.label }}</dt>
            <dd class="truncate text-[13px] font-medium text-slate-900">{{ st.value }}</dd>
          </div>
        </dl>
      </div>
    </Transition>
  </header>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { RadioGroup, RadioGroupLabel, RadioGroupOption, Listbox, ListboxButton, ListboxOptions, ListboxOption } from '@headlessui/vue';
import {
  faChevronDown, faCheck, faRotateRight, faCircleHalfStroke, faSun, faMoon, faMagnifyingGlass, faBell, faBellSlash,
} from '@fortawesome/free-solid-svg-icons';
import StatusPill from './StatusPill.vue';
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
  // { view: { headline, detail, status, stats: [{ label, value }] } }
  previews: { type: Object, default: () => ({}) },
  // Browser notifications: on | off | blocked | unsupported
  notify: { type: String, default: 'unsupported' },
});
defineEmits(['update:range', 'update:shard', 'update:view', 'refresh', 'search', 'notify']);

const NOTIFY_TITLE = {
  on: 'Notifications on: an alert that turns to Act shows here even with the tab in the background. Click to turn off',
  off: 'Notify me when an alert turns to Act',
  blocked: 'Notifications are blocked for this site: allow them in the browser settings',
};

// Hover a tab for its verdict: after a short pause, so moving across the
// tabs does not flash every card.
const peek = ref(null);
let peekTimer = null;
function peekSoon(v, i, el, delay = 300) {
  clearTimeout(peekTimer);
  peekTimer = setTimeout(() => {
    const r = el.getBoundingClientRect();
    peek.value = { key: v.key, label: v.label, n: i + 1, x: Math.max(8, Math.min(r.left - 8, window.innerWidth - 330)), y: r.bottom + 6 };
  }, delay);
}
function peekOff() {
  clearTimeout(peekTimer);
  peek.value = null;
}
// A view opened by any route (keys, search, a link) closes the preview.
watch(() => props.view, peekOff);

const currentLabel = computed(() => props.views.find((v) => v.key === props.view)?.label || '');
// Only states worth a glance get a dot.
const DOT = { warning: 'bg-amber-500', critical: 'bg-rose-500' };
const STATE_WORD = { warning: 'needs watching', critical: 'needs action' };
const themeLabel = computed(() => ({ system: 'Auto', light: 'Light', dark: 'Dark' }[themePref.value] || 'Auto'));
const themeIcon = computed(() => ({ system: faCircleHalfStroke, light: faSun, dark: faMoon }[themePref.value] || faCircleHalfStroke));

const shardCount = computed(() => props.shards.length);
const statusLabel = computed(() => ({ loading: 'Connecting', ok: 'Live', stale: 'Stale', error: 'Offline' }[props.status] || props.status));
const dotClass = computed(() => ({
  ok: 'bg-emerald-500', stale: 'bg-amber-500', error: 'bg-rose-500', loading: 'bg-slate-400 animate-pulse',
}[props.status] || 'bg-slate-400'));
</script>
