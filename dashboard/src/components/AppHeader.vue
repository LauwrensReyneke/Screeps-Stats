<template>
  <header class="sticky top-0 z-40 border-b border-slate-200 bg-canvas/85 backdrop-blur-md supports-[backdrop-filter]:bg-canvas/75">
    <!-- Context, the global filters and the one primary action. -->
    <div class="mx-auto flex min-h-14 w-full max-w-[1400px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 sm:px-8">
      <div class="flex min-w-0 items-center gap-2.5">
        <span class="flex size-7 shrink-0 items-center justify-center rounded-md bg-ink ring-1 ring-inset ring-white/10">
          <img :src="logo" alt="" class="h-3.5 w-auto" />
        </span>
        <span class="text-base font-semibold tracking-tight text-slate-900">Colony</span>
        <span class="text-slate-300" aria-hidden="true">/</span>
        <span class="truncate text-base text-slate-500">{{ currentLabel }}</span>
      </div>

      <div class="ml-auto flex flex-wrap items-center gap-2">
        <!-- Live state: a dot, a word and how old the snapshot is (when the
             API read the game, not when the browser asked); why, when stale. -->
        <span
          class="hidden items-center gap-1.5 pr-1 text-xs text-slate-500 md:inline-flex"
          :title="liveTitle"
        >
          <span class="size-1.5 rounded-full" :class="dotClass"></span>
          <span class="font-medium text-slate-700">{{ statusLabel }}</span>
          <span v-if="snapshotAge !== null" class="font-mono text-2xs text-slate-400">{{ fmtAgo(snapshotAge) }} old</span>
        </span>

        <!-- Command bar trigger. -->
        <button
          type="button"
          class="btn-outline hidden w-56 justify-between font-normal text-slate-400 lg:inline-flex"
          aria-label="Search or jump to (Cmd K)"
          @click="$emit('search')"
        >
          <span class="inline-flex items-center gap-2"><font-awesome-icon :icon="faMagnifyingGlass" class="text-2xs" />Search or jump to…</span>
          <kbd class="kbd">⌘K</kbd>
        </button>
        <button type="button" class="btn-icon lg:hidden" aria-label="Search (Cmd K)" @click="$emit('search')">
          <font-awesome-icon :icon="faMagnifyingGlass" class="text-xs" />
        </button>

        <!-- Range -->
        <RadioGroup :modelValue="range" class="flex h-8 items-center rounded-md border border-slate-200 bg-white p-0.5" @update:modelValue="$emit('update:range', $event)">
          <RadioGroupLabel class="sr-only">Time range</RadioGroupLabel>
          <RadioGroupOption v-for="opt in ranges" :key="opt.key" v-slot="{ checked }" :value="opt.key" as="template">
            <button
              type="button"
              class="h-full rounded-[5px] px-2 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
              :class="checked ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:text-slate-900'"
            >{{ opt.label }}</button>
          </RadioGroupOption>
        </RadioGroup>

        <!-- Shard -->
        <Listbox v-if="shards.length > 1" :modelValue="shard" as="div" class="relative" @update:modelValue="$emit('update:shard', $event)">
          <ListboxButton class="btn-outline">
            <span class="font-mono text-xs">{{ shard === 'all' ? 'All shards' : shard }}</span>
            <font-awesome-icon :icon="faChevronDown" class="text-[9px] text-slate-400" />
          </ListboxButton>
          <transition leave-active-class="transition duration-100" leave-from-class="opacity-100" leave-to-class="opacity-0">
            <ListboxOptions class="overlay absolute right-0 z-30 mt-1 w-40 overflow-hidden rounded-lg p-1 text-sm focus:outline-none">
              <ListboxOption v-for="opt in ['all', ...shards]" :key="opt" v-slot="{ active, selected }" :value="opt">
                <li class="flex cursor-pointer items-center justify-between rounded-md px-2 py-1.5" :class="active ? 'bg-slate-100 text-slate-900' : 'text-slate-700'">
                  <span class="font-mono text-xs">{{ opt === 'all' ? 'All shards' : opt }}</span>
                  <font-awesome-icon v-if="selected" :icon="faCheck" class="text-2xs text-slate-500" />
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
          <font-awesome-icon :icon="notify === 'on' ? faBell : faBellSlash" class="text-xs" />
        </button>
        <button type="button" class="btn-icon" :aria-label="`Theme: ${themeLabel}. Click to change`" :title="`Theme: ${themeLabel}`" @click="cycleTheme">
          <font-awesome-icon :icon="themeIcon" class="text-xs" />
        </button>

        <button type="button" class="btn-primary px-2.5 sm:px-3" :disabled="refreshing" aria-label="Refresh" aria-keyshortcuts="R" @click="$emit('refresh')">
          <font-awesome-icon :icon="faRotateRight" class="text-2xs" :class="{ 'animate-spin': refreshing }" />
          <span class="hidden sm:inline">Refresh</span>
        </button>
      </div>
    </div>

    <!-- Views. Scrolls sideways on a narrow screen and never shows a bar. -->
    <nav class="no-scrollbar mx-auto flex w-full max-w-[1400px] gap-5 overflow-x-auto overflow-y-hidden px-4 sm:px-8" aria-label="Views">
      <template v-for="(v, i) in views" :key="v.key">
      <!-- The views that change the game sit apart, under Act. -->
      <span v-if="v.group && v.group !== views[i - 1]?.group" class="flex shrink-0 items-center gap-2 pl-1" aria-hidden="true">
        <span class="h-4 w-px bg-slate-200"></span>
        <span class="text-2xs font-medium uppercase tracking-[0.06em] text-slate-400">{{ v.group }}</span>
      </span>
      <button
        type="button"
        class="relative flex h-10 shrink-0 items-center gap-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:text-slate-900"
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
          class="min-w-[18px] rounded-full px-1.5 text-center text-2xs font-medium leading-[18px]"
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
      </template>
    </nav>

    <!-- A view's verdict on hover, without opening it. -->
    <Transition enter-active-class="transition duration-100" enter-from-class="opacity-0 -translate-y-0.5" leave-active-class="transition duration-75" leave-to-class="opacity-0">
      <div
        v-if="peek && peekData" id="tab-peek" role="tooltip"
        class="overlay pointer-events-none fixed z-50 w-80 rounded-lg p-3"
        :style="{ left: `${peek.x}px`, top: `${peek.y}px` }"
      >
        <p class="flex items-center gap-2 text-xs text-slate-500">
          {{ peek.label }} <kbd class="kbd">{{ peek.n }}</kbd>
          <StatusPill v-if="peekData.status !== 'good'" class="ml-auto" :level="peekData.status" />
        </p>
        <p class="mt-1.5 text-sm font-medium leading-snug text-slate-900">{{ peekData.headline }}</p>
        <p v-if="peekData.detail" class="mt-0.5 line-clamp-3 text-xs text-slate-500">{{ peekData.detail }}</p>
        <dl v-if="peekData.stats?.length" class="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-slate-200 pt-2.5">
          <div v-for="st in peekData.stats" :key="st.label" class="min-w-0">
            <dt class="truncate text-2xs text-slate-500">{{ st.label }}</dt>
            <dd class="truncate text-sm font-medium text-slate-900">{{ st.value }}</dd>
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
import { fmtInt, fmtAgo } from '../lib/format.js';

const props = defineProps({
  ranges: { type: Array, required: true },
  range: { type: String, required: true },
  shards: { type: Array, default: () => [] },
  shard: { type: String, default: 'all' },
  status: { type: String, default: 'loading' },
  // How old the snapshot on screen is (ms), and why it is stale when it is.
  snapshotAge: { type: Number, default: null },
  staleReason: { type: String, default: '' },
  tick: { type: Number, default: 0 },
  refreshing: { type: Boolean, default: false },
  views: { type: Array, default: () => [] },
  view: { type: String, default: 'overview' },
  badges: { type: Object, default: () => ({}) },
  // (key) => { headline, detail, status, stats: [{ label, value }] }: built
  // for the hovered tab only.
  previewFor: { type: Function, default: () => null },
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

const peekData = computed(() => (peek.value ? props.previewFor(peek.value.key) : null));
const liveTitle = computed(() => [
  props.tick ? `Game tick ${fmtInt(props.tick)}` : null,
  shardCount.value ? `${shardCount.value} shard${shardCount.value === 1 ? '' : 's'}` : null,
  props.staleReason ? `Stale: ${props.staleReason}` : null,
].filter(Boolean).join(' · '));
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
